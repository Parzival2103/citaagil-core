import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { voidRefund } from '@/usecases/void-refund'
import { testDatabaseUrl } from '../helpers/db'
import {
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const key = () => randomUUID()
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

async function paidEvent() {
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
  const { paymentId } = await registerPayment(owner, event.id, {
    idempotencyKey: key(),
    amount: '2000.00',
    method: 'CASH',
  })
  return { venue, event, paymentId }
}

describe('voidRefund y PAYMENT_HAS_REFUNDS', () => {
  beforeEach(resetScheduling)

  it('CA-17: con devolución vigente no se anula el pago; anular la devolución lo permite', async () => {
    const { event, paymentId } = await paidEvent()
    const { refundId } = await registerRefund(owner, paymentId, {
      idempotencyKey: key(),
      amount: '500.00',
      method: 'CASH',
      reason: 'Ajuste',
    })
    await expect(
      reversePayment(owner, paymentId, { idempotencyKey: key(), reason: 'Error' }),
    ).rejects.toMatchObject({
      code: 'PAYMENT_HAS_REFUNDS',
    })
    expect(await collectedOf(event.id)).toBe(150_000n)
    await voidRefund(owner, refundId, { idempotencyKey: key(), reason: 'La devolución no se hizo' })
    expect(await collectedOf(event.id)).toBe(200_000n)
    const adjs = await prisma.commissionEntry.findMany({
      where: { kind: 'REFUND_ADJ' },
      orderBy: { createdAt: 'asc' },
    })
    expect(adjs.map((e) => [e.sourceType, e.baseAmount, e.amount])).toEqual([
      ['REFUND', -50_000n, -5_000n],
      ['REFUND_VOID', 50_000n, 5_000n],
    ])
    await reversePayment(owner, paymentId, { idempotencyKey: key(), reason: 'Error de captura' })
    expect(await collectedOf(event.id)).toBe(0n)
  })

  it('anular dos veces → REFUND_VOIDED; misma clave repite; V no anula', async () => {
    const { venue, paymentId } = await paidEvent()
    const { refundId } = await registerRefund(owner, paymentId, {
      idempotencyKey: key(),
      amount: '100.00',
      method: 'CASH',
      reason: 'Ajuste',
    })
    const input = { idempotencyKey: key(), reason: 'No procedía' }
    const first = await voidRefund(owner, refundId, input)
    expect(await voidRefund(owner, refundId, input)).toEqual(first)
    await expect(
      voidRefund(owner, refundId, { idempotencyKey: key(), reason: 'Otra vez' }),
    ).rejects.toMatchObject({ code: 'REFUND_VOIDED' })
    await expect(
      voidRefund(sellerOf(venue.id), refundId, { idempotencyKey: key(), reason: 'x x x' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('después de anular una devolución, la siguiente libera la base restaurada (§5.6)', async () => {
    const { paymentId } = await paidEvent()
    const r1 = await registerRefund(owner, paymentId, {
      idempotencyKey: key(),
      amount: '2000.00',
      method: 'CASH',
      reason: 'Total',
    })
    await voidRefund(owner, r1.refundId, { idempotencyKey: key(), reason: 'No se hizo' })
    await registerRefund(owner, paymentId, {
      idempotencyKey: key(),
      amount: '1000.00',
      method: 'CASH',
      reason: 'Parcial',
    })
    const last = await prisma.commissionEntry.findFirstOrThrow({
      where: { kind: 'REFUND_ADJ', sourceType: 'REFUND' },
      orderBy: { createdAt: 'desc' },
    })
    expect(last).toMatchObject({ baseAmount: -100_000n, amount: -10_000n })
  })

  for (const winner of ['refund', 'reverse'] as const) {
    it(`CA-16 (e): anulación contra devolución del mismo pago — gana ${winner}`, async () => {
      const { event, paymentId } = await paidEvent()
      const holder = new pg.Client({ connectionString: testDatabaseUrl })
      const observer = new pg.Client({ connectionString: testDatabaseUrl })
      await holder.connect()
      await observer.connect()
      const doRefund = () =>
        registerRefund(owner, paymentId, {
          idempotencyKey: key(),
          amount: '100.00',
          method: 'CASH',
          reason: 'Ajuste',
        }).then(
          () => 'ok' as const,
          (e: unknown) => e,
        )
      const doReverse = () =>
        reversePayment(owner, paymentId, { idempotencyKey: key(), reason: 'Error' }).then(
          () => 'ok' as const,
          (e: unknown) => e,
        )
      try {
        await holder.query('BEGIN')
        await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
        const first = winner === 'refund' ? doRefund() : doReverse()
        await waitForLockWait(observer, 1)
        const second = winner === 'refund' ? doReverse() : doRefund()
        await waitForLockWait(observer, 2)
        await holder.query('COMMIT')
        expect(await first).toBe('ok')
        expect(await second).toMatchObject({
          code: winner === 'refund' ? 'PAYMENT_HAS_REFUNDS' : 'PAYMENT_REVERSED',
        })
      } finally {
        await holder.end()
        await observer.end()
      }
    })
  }
})
