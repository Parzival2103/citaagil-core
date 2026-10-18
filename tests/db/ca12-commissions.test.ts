import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { commissionsQueries } from '@/modules/commissions/queries'
import { eventsService } from '@/modules/events/service'
import { quoteEventLine } from '@/usecases/quote-event-line'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { owner, resetScheduling, seedHeldEvent, seedVenue } from '../helpers/scheduling-seed'

const k = () => randomUUID()
const pay = (eventId: string, amount: string) =>
  registerPayment(owner, eventId, { idempotencyKey: k(), amount, method: 'CASH' })
const refund = (paymentId: string, amount: string) =>
  registerRefund(owner, paymentId, {
    idempotencyKey: k(),
    amount,
    method: 'CASH',
    reason: 'Devolución CA-12',
  })

describe('CA-12 completo (salvo payCommission, V6)', () => {
  beforeEach(resetScheduling)

  it('asientos con beneficiario y tasa de origen, base limitada al contratado y comisionSobreBase', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await prisma.user.update({ where: { id: 'u-seller' }, data: { defaultCommissionBps: 1000 } })
    await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
    await prisma.user.create({
      data: { id: 's2', name: 'S2', email: 's2@x.test', role: 'SELLER', defaultCommissionBps: 800 },
    })
    await prisma.userVenueAssignment.create({ data: { userId: 's2', venueId: venue.id } })
    await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_500_000n,
        amount: 1_500_000n,
      },
    })
    // Cambiar el default de S1 después no altera el evento (D-19).
    await prisma.user.update({ where: { id: 'u-seller' }, data: { defaultCommissionBps: 1500 } })
    expect(
      (await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).commissionRateBps,
    ).toBe(1000)

    const p1 = await pay(event.id, '10000.00')
    await eventsService.changeSeller(owner, event.id, { sellerId: 's2', reason: 'Reparto' })
    expect(
      (await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).commissionRateBps,
    ).toBe(800)
    const p2 = await pay(event.id, '7000.00')
    await reversePayment(owner, p1.paymentId, { idempotencyKey: k(), reason: 'Error' })
    await pay(event.id, '3000.00')
    await refund(p2.paymentId, '2000.00')
    await refund(p2.paymentId, '2000.00')
    await refund(p2.paymentId, '3000.00')

    const entries = await prisma.commissionEntry.findMany({
      where: { eventId: event.id },
      orderBy: { createdAt: 'asc' },
    })
    expect(entries.map((e) => [e.kind, e.beneficiaryUserId, e.baseAmount, e.amount])).toEqual([
      ['ACCRUAL', 'u-seller', 1_000_000n, 100_000n],
      ['ACCRUAL', 's2', 500_000n, 40_000n],
      ['REVERSAL', 'u-seller', -1_000_000n, -100_000n],
      ['ACCRUAL', 's2', 300_000n, 24_000n],
      ['REFUND_ADJ', 's2', -200_000n, -16_000n],
      ['REFUND_ADJ', 's2', -200_000n, -16_000n],
      ['REFUND_ADJ', 's2', -100_000n, -8_000n],
    ])
    const balance = (who: string) =>
      entries.filter((e) => e.beneficiaryUserId === who).reduce((s, e) => s + e.amount, 0n)
    expect(balance('u-seller')).toBe(0n)
    expect(balance('s2')).toBe(24_000n)

    // Reducir el contratado a 200 000 con pagos vigentes: los asientos no cambian y aparece comisionSobreBase.
    await quoteEventLine(
      owner,
      event.id,
      { kind: 'DISCOUNT', description: 'Ajuste CA-12', amount: '-13000.00' },
      { reason: 'Reducción pactada' },
    )
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id } })).toBe(7)
    expect(await commissionsQueries.forEvent(owner, event.id)).toEqual({
      consumedBase: 300_000n,
      overBase: true,
    })
  })
})
