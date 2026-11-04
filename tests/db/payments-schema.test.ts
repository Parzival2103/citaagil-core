import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

async function seedPayment() {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'HOLD' })
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 100_000n,
      method: 'CASH',
      paidAt: new Date(),
      registeredById: 'u-owner',
    },
  })
  return { event, payment }
}

describe('esquema de pagos (I-03, I-07b)', () => {
  beforeEach(resetScheduling)

  it('un pago no admite importe cero', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await expect(
      prisma.payment.create({
        data: {
          eventId: event.id,
          amount: 0n,
          method: 'CASH',
          paidAt: new Date(),
          registeredById: 'u-owner',
        },
      }),
    ).rejects.toThrow()
  })

  it('importe, método y fecha no se editan; el estado solo pasa de POSTED a REVERSED; no se borra', async () => {
    const { payment } = await seedPayment()
    await withPgClient(async (c) => {
      await expect(
        c.query('UPDATE payments SET amount = 1 WHERE id = $1', [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE payments SET method = 'TRANSFER' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE payments SET paid_at = paid_at - interval '1 day' WHERE id = $1`, [
          payment.id,
        ]),
      ).rejects.toThrow(/I-03/)
      await c.query(`UPDATE payments SET status = 'REVERSED' WHERE id = $1`, [payment.id])
      await expect(
        c.query(`UPDATE payments SET status = 'POSTED' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(c.query('DELETE FROM payments WHERE id = $1', [payment.id])).rejects.toThrow(
        /I-03/,
      )
    })
  })

  it('un asiento no se edita ni se borra y es único por origen, tipo y beneficiario', async () => {
    const { event, payment } = await seedPayment()
    const data = {
      eventId: event.id,
      beneficiaryUserId: 'u-seller',
      rateBps: 1000,
      kind: 'ACCRUAL' as const,
      amount: 10_000n,
      baseAmount: 100_000n,
      sourceType: 'PAYMENT' as const,
      sourceId: payment.id,
    }
    const entry = await prisma.commissionEntry.create({ data })
    await expect(prisma.commissionEntry.create({ data })).rejects.toThrow()
    await withPgClient(async (c) => {
      await expect(
        c.query('UPDATE commission_entries SET amount = 1 WHERE id = $1', [entry.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query('DELETE FROM commission_entries WHERE id = $1', [entry.id]),
      ).rejects.toThrow(/I-03/)
    })
  })
})
