import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { testDatabaseUrl } from '../helpers/db'
import {
  adminOf,
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })
const refund = (amount: string, reason = 'Cambio de paquete') => ({
  idempotencyKey: randomUUID(),
  amount,
  method: 'TRANSFER' as const,
  reason,
})
const collectedOf = async (eventId: string) => {
  const p = await prisma.payment.aggregate({
    where: { eventId, status: 'POSTED' },
    _sum: { amount: true },
  })
  const r = await prisma.refund.aggregate({
    where: { eventId, status: 'POSTED' },
    _sum: { amount: true },
  })
  return (p._sum.amount ?? 0n) - (r._sum.amount ?? 0n)
}

async function confirmedWithPayment(amount = '2000.00') {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 400_000n,
      amount: 400_000n,
    },
  })
  const { paymentId } = await registerPayment(owner, event.id, pay(amount))
  return { venue, event, paymentId }
}

describe('registerRefund', () => {
  beforeEach(resetScheduling)

  it('CA-17: devolver 500.00 de un pago de 2 000.00 → cobrado 1 500.00, disponible 1 500.00, REFUND_ADJ', async () => {
    const { event, paymentId } = await confirmedWithPayment()
    const result = await registerRefund(owner, paymentId, refund('500.00'))
    expect(await collectedOf(event.id)).toBe(150_000n)
    const r = await prisma.refund.findUniqueOrThrow({ where: { id: result.refundId } })
    expect(r).toMatchObject({
      amount: 50_000n,
      method: 'TRANSFER',
      status: 'POSTED',
      reason: 'Cambio de paquete',
    })
    const adj = await prisma.commissionEntry.findFirstOrThrow({ where: { kind: 'REFUND_ADJ' } })
    expect(adj).toMatchObject({
      beneficiaryUserId: 'u-seller',
      rateBps: 1000,
      baseAmount: -50_000n,
      amount: -5_000n,
      sourceType: 'REFUND',
      sourceId: result.refundId,
    })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
  })

  it('CA-17: devolver más que el disponible → REFUND_EXCEEDS_AVAILABLE; un pago anulado no se devuelve', async () => {
    const { event, paymentId } = await confirmedWithPayment()
    await expect(registerRefund(owner, paymentId, refund('2500.00'))).rejects.toMatchObject({
      code: 'REFUND_EXCEEDS_AVAILABLE',
      field: 'amount',
    })
    const other = await registerPayment(owner, event.id, pay('100.00'))
    await reversePayment(owner, other.paymentId, {
      idempotencyKey: randomUUID(),
      reason: 'Duplicado',
    })
    await expect(registerRefund(owner, other.paymentId, refund('50.00'))).rejects.toMatchObject({
      code: 'PAYMENT_REVERSED',
    })
  })

  it('misma clave repite sin duplicar; V no devuelve; A de otro salón tampoco (CA-1)', async () => {
    const { venue, paymentId } = await confirmedWithPayment()
    const input = refund('100.00')
    const first = await registerRefund(owner, paymentId, input)
    expect(await registerRefund(owner, paymentId, input)).toEqual(first)
    expect(await prisma.refund.count()).toBe(1)
    const other = await seedVenue({ name: 'Otro' })
    await expect(
      registerRefund(sellerOf(venue.id), paymentId, refund('100.00')),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      registerRefund(adminOf(other.id), paymentId, refund('100.00')),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('una devolución total de un apartado vencido lo vuelve expirable (cobrado = 0)', async () => {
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
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
    await registerRefund(owner, paymentId, refund('1000.00'))
    expect(await runHoldsExpire()).toEqual({ checked: 1, expired: 1 })
  })

  it('CA-16 (b): dos devoluciones simultáneas de 15.00 sobre un pago de 20.00 → la segunda excede', async () => {
    const { paymentId } = await confirmedWithPayment('20.00')
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    const eventId = (await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).eventId
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId])
      const a = registerRefund(owner, paymentId, refund('15.00')).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 1)
      const b = registerRefund(owner, paymentId, refund('15.00')).then(
        () => 'ok' as const,
        (e: unknown) => e,
      )
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      expect(await a).toBe('ok')
      expect(await b).toMatchObject({ code: 'REFUND_EXCEEDS_AVAILABLE' })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await prisma.refund.count()).toBe(1)
  })
})
