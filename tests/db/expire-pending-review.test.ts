import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { paymentsQueries } from '@/modules/payments/queries'
import { OccupancyOverlapError } from '@/modules/scheduling/service'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { holdEvent } from '@/usecases/hold-event'
import {
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
} from '../helpers/scheduling-seed'

const system = systemCtx('worker:holds.expire')
const hourAgo = () => new Date(Date.now() - 3_600_000)

/** HOLD vencido hace una hora, con 4 500.00 en un abono pendiente de revisión. */
async function expiredHoldWithPending() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: hourAgo() })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 450_000n,
      method: 'TRANSFER',
      paidAt: new Date(),
      registeredById: 'u-seller',
      status: 'PENDING_REVIEW',
    },
  })
  return { venue, event, payment }
}

describe('apartado vencido con un abono en revisión (decisión 5 de V6a)', () => {
  beforeEach(resetScheduling)

  it('el cron no lo expira y la ocupación se conserva', async () => {
    const { event } = await expiredHoldWithPending()
    expect(await runHoldsExpire(new Date())).toEqual({ checked: 0, expired: 0 })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await occupancyOf(event.id)).not.toBeNull()
  })

  it('expireHoldIfDue tampoco lo expira, aun llamado directo', async () => {
    const { event } = await expiredHoldWithPending()
    expect(await expireHoldIfDue(system, event.id)).toEqual({ expired: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('apartar otro evento sobre la misma fecha choca en lugar de expirarlo en línea', async () => {
    const { venue, event } = await expiredHoldWithPending()
    const other = await seedEvent(venue.id)
    await expect(
      holdEvent(owner, other.id, { idempotencyKey: randomUUID() }),
    ).rejects.toBeInstanceOf(OccupancyOverlapError)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await occupancyOf(event.id)).not.toBeNull()
  })

  it('si se rechaza el abono y no queda otro dinero, el apartado vuelve a poder expirar', async () => {
    const { event, payment } = await expiredHoldWithPending()
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'REJECTED' } })
    expect(await runHoldsExpire(new Date())).toEqual({ checked: 1, expired: 1 })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'EXPIRED',
    )
    expect(await occupancyOf(event.id)).toBeNull()
  })

  it('el indicador apartadoVencidoEnRevision se enciende con cobrado 0 y cede al de abono cobrado', async () => {
    const { event, payment } = await expiredHoldWithPending()
    const pending = await paymentsQueries.forEvent(owner, event.id)
    expect(pending.money.indicators).toMatchObject({
      apartadoVencidoEnRevision: true,
      apartadoVencidoConAbono: false,
    })
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'POSTED' } })
    const posted = await paymentsQueries.forEvent(owner, event.id)
    expect(posted.money.indicators).toMatchObject({
      apartadoVencidoEnRevision: false,
      apartadoVencidoConAbono: true,
    })
  })

  it('inReviewByEvents suma solo lo pendiente por evento', async () => {
    const { event, payment } = await expiredHoldWithPending()
    expect((await paymentsQueries.inReviewByEvents([event.id])).get(event.id)).toBe(450_000n)
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'REJECTED' } })
    expect((await paymentsQueries.inReviewByEvents([event.id])).get(event.id) ?? 0n).toBe(0n)
    expect((await paymentsQueries.inReviewByEvents([])).size).toBe(0)
  })
})
