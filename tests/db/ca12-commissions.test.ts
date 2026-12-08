import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { commissionsQueries } from '@/modules/commissions/queries'
import { eventsService } from '@/modules/events/service'
import { quoteEventLine } from '@/usecases/quote-event-line'
import { payCommission } from '@/usecases/pay-commission'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { testDatabaseUrl } from '../helpers/db'
import { owner, resetScheduling, seedHeldEvent, seedVenue } from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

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

describe('CA-12 completo', () => {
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
    const p3 = await pay(event.id, '3000.00')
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
      { kind: 'DISCOUNT', description: 'Ajuste CA-12', amount: '13000.00' },
      { reason: 'Reducción pactada' },
    )
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id } })).toBe(7)
    expect(await commissionsQueries.forEvent(owner, event.id)).toEqual({
      consumedBase: 300_000n,
      overBase: true,
    })

    // D-36: mientras el evento no esté liberado no hay nada que pagar.
    await expect(
      payCommission(owner, {
        idempotencyKey: k(),
        beneficiaryUserId: 's2',
        amount: '240.00',
        method: 'CASH',
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' })
    await prisma.event.update({
      where: { id: event.id },
      data: { status: 'CONFIRMED', eventDate: '2026-01-17' },
    })
    const ca12PayKey = k()
    const paid = await payCommission(owner, {
      idempotencyKey: ca12PayKey,
      beneficiaryUserId: 's2',
      amount: '240.00',
      method: 'CASH',
    })
    expect(paid.balance).toBe('0')
    const replay = await payCommission(owner, {
      idempotencyKey: ca12PayKey,
      beneficiaryUserId: 's2',
      amount: '240.00',
      method: 'CASH',
    })
    expect(replay.paymentId).toBe(paid.paymentId)
    await expect(
      payCommission(owner, {
        idempotencyKey: k(),
        beneficiaryUserId: 's2',
        amount: '1.00',
        method: 'CASH',
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' })
    await reversePayment(owner, p3.paymentId, { idempotencyKey: k(), reason: 'Anula el tercero' })
    const after = await prisma.commissionEntry.aggregate({
      where: { beneficiaryUserId: 's2' },
      _sum: { amount: true },
    })
    expect(after._sum.amount).toBe(-24_000n)
    expect(await prisma.commissionPayment.count({ where: { beneficiaryUserId: 's2' } })).toBe(1)
  })

  it('CA-16 (g): dos payCommission simultáneos por el saldo total → uno commitea y el otro excede', async () => {
    const venue = await seedVenue({ name: 'CA-16g' })
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
    await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_500_000n,
        amount: 1_500_000n,
      },
    })
    await pay(event.id, '3000.00')
    await prisma.event.update({
      where: { id: event.id },
      data: { status: 'CONFIRMED', eventDate: '2026-01-17' },
    })

    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE', ['u-seller'])
      const a = payCommission(owner, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-seller',
        amount: '300.00',
        method: 'CASH',
      })
      await waitForLockWait(observer, 1)
      const b = payCommission(owner, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-seller',
        amount: '300.00',
        method: 'CASH',
      })
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      const results = await Promise.allSettled([a, b])
      const ok = results.filter((r) => r.status === 'fulfilled')
      const bad = results.filter((r) => r.status === 'rejected')
      expect(ok).toHaveLength(1)
      expect(bad).toHaveLength(1)
      expect((bad[0] as PromiseRejectedResult).reason).toMatchObject({
        code: 'INSUFFICIENT_BALANCE',
      })
    } finally {
      await holder.end()
      await observer.end()
    }
  })
})
