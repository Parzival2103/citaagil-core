import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

describe('esquema V6b caja (gastos, pagos de comisión, I-03, I-10)', () => {
  let expenseId: string
  let eventId: string
  let otherVenueId: string

  beforeEach(async () => {
    await resetScheduling()
    const venue = await seedVenue()
    const otherVenue = await seedVenue({ name: 'Otro' })
    otherVenueId = otherVenue.id
    const event = await seedEvent(venue.id)
    eventId = event.id
    const expense = await prisma.expense.create({
      data: {
        amount: 100n,
        category: 'RENT',
        method: 'CASH',
        spentAt: new Date(),
        concept: 'x',
        byId: 'u-owner',
        venueId: venue.id,
        eventId: event.id,
        status: 'POSTED',
      },
    })
    expenseId = expense.id
    await prisma.expenseVoid.create({
      data: { expenseId: expense.id, reason: 'corrección', byId: 'u-owner' },
    })
  })

  it('rechaza editar el importe de un gasto y borrar su anulación', async () => {
    await expect(
      prisma.$executeRaw`UPDATE expenses SET amount = 1 WHERE id = ${expenseId}`,
    ).rejects.toThrow(/I-03/)
    await expect(
      prisma.$executeRaw`DELETE FROM expense_voids WHERE expense_id = ${expenseId}`,
    ).rejects.toThrow(/I-10/)
  })

  it('rechaza un gasto de evento con otro salón y un devengo sin evento', async () => {
    await expect(
      prisma.$executeRaw`INSERT INTO expenses (id, amount, category, method, spent_at, concept, by_id, venue_id, event_id)
        VALUES (${randomUUID()}, 100, 'RENT', 'CASH', now(), 'x', 'u-owner', ${otherVenueId}, ${eventId})`,
    ).rejects.toThrow()
    await expect(
      prisma.$executeRaw`INSERT INTO commission_entries (id, beneficiary_user_id, rate_bps, kind, amount, base_amount, source_type, source_id)
        VALUES (${randomUUID()}, 'u-seller', 1000, 'ACCRUAL', 0, 0, 'PAYMENT', ${randomUUID()})`,
    ).rejects.toThrow(/commission_entries_event_required/)
  })

  it('rechaza editar el importe de un pago de comisión y borrar su anulación', async () => {
    const payment = await prisma.commissionPayment.create({
      data: {
        beneficiaryUserId: 'u-seller',
        amount: 100n,
        method: 'CASH',
        paidAt: new Date(),
        byId: 'u-owner',
      },
    })
    await expect(
      prisma.$executeRaw`UPDATE commission_payments SET amount = 1 WHERE id = ${payment.id}`,
    ).rejects.toThrow(/I-03/)
    expect(
      (await prisma.commissionPayment.findUniqueOrThrow({ where: { id: payment.id } })).amount,
    ).toBe(100n)
    await prisma.commissionPaymentVoid.create({
      data: { commissionPaymentId: payment.id, reason: 'error de captura', byId: 'u-owner' },
    })
    await expect(
      prisma.$executeRaw`DELETE FROM commission_payment_voids WHERE commission_payment_id = ${payment.id}`,
    ).rejects.toThrow(/I-10/)
    expect(
      await prisma.commissionPaymentVoid.count({ where: { commissionPaymentId: payment.id } }),
    ).toBe(1)
  })

  it('permite un PAYOUT de comisión sin evento', async () => {
    await expect(
      prisma.commissionEntry.create({
        data: {
          eventId: null,
          beneficiaryUserId: 'u-seller',
          rateBps: 1000,
          kind: 'PAYOUT',
          amount: 0n,
          baseAmount: 0n,
          sourceType: 'COMMISSION_PAYMENT',
          sourceId: randomUUID(),
        },
      }),
    ).resolves.toBeDefined()
  })
})
