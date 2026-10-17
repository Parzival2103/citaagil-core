import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { holdEvent } from '@/usecases/hold-event'
import { registerPayment } from '@/usecases/register-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import { testDatabaseUrl } from '../helpers/db'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const worker = systemCtx('worker:holds.expire')
const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })

/** HOLD con un abono de 1 000.00 (bajo el anticipo de 4 500.00) y luego vencido. */
async function expiredHoldWithPayment() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  const { paymentId } = await registerPayment(owner, event.id, pay('1000.00'))
  await prisma.event.update({
    where: { id: event.id },
    data: { holdExpiresAt: new Date(Date.now() - 1_000) },
  })
  return { venue, event, paymentId }
}

describe('D-14: un apartado vencido con dinero no se libera solo (CA-3)', () => {
  beforeEach(resetScheduling)

  it('ni el cron ni la expiración en línea lo expiran; un apartado solapado choca; V no puede abonar', async () => {
    const { venue, event } = await expiredHoldWithPayment()
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
    expect(await expireHoldIfDue(worker, event.id)).toEqual({ expired: false })
    expect(
      await prisma.idempotencyRecord.count({ where: { key: { startsWith: 'hold-expire:' } } }),
    ).toBe(0)
    const rival = await seedEvent(venue.id, { eventDate: '2030-03-16' })
    await expect(
      holdEvent(owner, rival.id, { idempotencyKey: randomUUID() }),
    ).rejects.toMatchObject({
      code: 'OCCUPANCY_CONFLICT',
    })
    await expect(
      registerPayment(sellerOf(venue.id), event.id, pay('500.00')),
    ).rejects.toMatchObject({
      code: 'HOLD_EXPIRED_ADMIN_REQUIRED',
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('con el abono anulado (cobrado = 0) vuelve a expirar solo (decisión 2)', async () => {
    const { event, paymentId } = await expiredHoldWithPayment()
    await reversePayment(owner, paymentId, {
      idempotencyKey: randomUUID(),
      reason: 'Error de captura',
    })
    expect(await runHoldsExpire()).toEqual({ checked: 1, expired: 1 })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'EXPIRED',
    )
  })

  it('CA-16 (d): expiración y abono sobre el mismo apartado vencido nunca ocurren ambos', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() - 1_000) })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const expiring = expireHoldIfDue(worker, event.id)
      await waitForLockWait(observer, 1)
      const paying = registerPayment(owner, event.id, pay('100.00')).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      expect(await expiring).toEqual({ expired: true })
      expect(await paying).toMatchObject({ code: 'PAYMENT_NOT_ALLOWED_IN_STATE' })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await prisma.payment.count()).toBe(0)
  })

  it('un apartado confirmado por abono ya no se expira', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_500_000n,
        amount: 1_500_000n,
      },
    })
    await registerPayment(owner, event.id, pay('4500.00'))
    expect(await expireHoldIfDue(worker, event.id)).toEqual({ expired: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
  })
})
