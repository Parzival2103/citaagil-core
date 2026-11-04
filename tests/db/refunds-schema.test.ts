import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

async function seedRefund() {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'CONFIRMED' })
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 200_000n,
      method: 'CASH',
      paidAt: new Date(),
      registeredById: 'u-owner',
    },
  })
  const refund = await prisma.refund.create({
    data: {
      paymentId: payment.id,
      eventId: event.id,
      amount: 50_000n,
      method: 'TRANSFER',
      refundedAt: new Date(),
      reason: 'Cambio de paquete',
      byId: 'u-owner',
    },
  })
  return { event, payment, refund }
}

describe('esquema de devoluciones (I-03)', () => {
  beforeEach(resetScheduling)

  it('una devolución no admite importe cero', async () => {
    const { event, payment } = await seedRefund()
    await expect(
      prisma.refund.create({
        data: {
          paymentId: payment.id,
          eventId: event.id,
          amount: 0n,
          method: 'CASH',
          refundedAt: new Date(),
          reason: 'x',
          byId: 'u-owner',
        },
      }),
    ).rejects.toThrow()
  })

  it('importe y fecha no se editan; solo POSTED → VOIDED; no se borra; la anulación es inmutable', async () => {
    const { refund } = await seedRefund()
    await withPgClient(async (c) => {
      await expect(
        c.query('UPDATE refunds SET amount = 1 WHERE id = $1', [refund.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE refunds SET refunded_at = refunded_at - interval '1 day' WHERE id = $1`, [
          refund.id,
        ]),
      ).rejects.toThrow(/I-03/)
      await c.query(`UPDATE refunds SET status = 'VOIDED' WHERE id = $1`, [refund.id])
      await expect(
        c.query(`UPDATE refunds SET status = 'POSTED' WHERE id = $1`, [refund.id]),
      ).rejects.toThrow(/I-03/)
      await expect(c.query('DELETE FROM refunds WHERE id = $1', [refund.id])).rejects.toThrow(
        /I-03/,
      )
    })
    const v = await prisma.refundVoid.create({
      data: { refundId: refund.id, reason: 'Error', byId: 'u-owner' },
    })
    await expect(
      prisma.refundVoid.create({ data: { refundId: refund.id, reason: 'Otra', byId: 'u-owner' } }),
    ).rejects.toThrow()
    await withPgClient(async (c) => {
      await expect(c.query('DELETE FROM refund_voids WHERE id = $1', [v.id])).rejects.toThrow(
        /I-03/,
      )
    })
  })
})
