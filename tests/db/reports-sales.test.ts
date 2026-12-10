import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { addLocalDays, localToInstant, startOfLocalDay } from '@/lib/time'
import { operatingResult, salesBySeller } from '@/modules/reports/domain/sales'
import { buildExport } from '@/modules/reports/export'
import { reportsQueries } from '@/modules/reports/queries'
import { payCommission } from '@/usecases/pay-commission'
import { registerExpense } from '@/usecases/register-expense'
import { registerPayment } from '@/usecases/register-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import {
  TZ,
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const k = () => randomUUID()

const octStart = startOfLocalDay('2026-10-01', TZ)
const novStart = startOfLocalDay('2026-11-01', TZ)
const decStart = startOfLocalDay(addLocalDays('2026-11-01', 30), TZ)

describe('reportsQueries (venta y resultado)', { concurrent: false }, () => {
  beforeEach(resetScheduling)

  it('la venta sigue el mes del evento y el resultado no mezcla la caja', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-20' })
    const customer = await prisma.customer.findUniqueOrThrow({ where: { id: event.customerId } })
    await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_500_000n,
        amount: 1_500_000n,
      },
    })
    const posted = await registerPayment(owner, event.id, {
      idempotencyKey: k(),
      amount: '2000.00',
      method: 'CASH',
      paidOn: '2026-10-15',
    })

    const hold = await seedEvent(venue.id, { status: 'HOLD', eventDate: '2026-11-08' })
    await prisma.eventLine.create({
      data: {
        eventId: hold.id,
        kind: 'BASE',
        description: 'Apartado',
        unitAmount: 800_000n,
        amount: 800_000n,
      },
    })

    const november = await reportsQueries.contractedSales(owner, { from: novStart, to: decStart })
    expect(november).toEqual([
      {
        eventId: event.id,
        eventDate: '2026-11-20',
        venueName: venue.name,
        customerName: customer.name,
        sellerId: 'u-seller',
        sellerName: 'Vendedora',
        contracted: 1_500_000n,
      },
    ])

    const october = await reportsQueries.contractedSales(owner, { from: octStart, to: novStart })
    expect(october).toEqual([])

    const octMoves = await reportsQueries.movements(owner, { from: octStart, to: novStart })
    expect(
      octMoves.filter((m) => m.source === 'PAYMENT' && m.sourceId === posted.paymentId),
    ).toEqual([expect.objectContaining({ signedAmount: 200_000n })])

    await reversePayment(owner, posted.paymentId, {
      idempotencyKey: k(),
      reason: 'Error de captura',
    })
    const reversedAt = localToInstant('2026-11-15', '12:00', TZ)
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        'ALTER TABLE payment_reversals DISABLE TRIGGER payment_reversals_frozen',
      )
      await tx.paymentReversal.update({
        where: { paymentId: posted.paymentId },
        data: { at: reversedAt },
      })
      await tx.$executeRawUnsafe(
        'ALTER TABLE payment_reversals ENABLE TRIGGER payment_reversals_frozen',
      )
    })

    const octAfter = await reportsQueries.movements(owner, { from: octStart, to: novStart })
    expect(
      octAfter.some(
        (m) => m.source === 'PAYMENT' && m.sourceId === posted.paymentId && m.signedAmount > 0n,
      ),
    ).toBe(true)
    expect(octAfter.some((m) => m.source === 'PAYMENT_REVERSAL')).toBe(false)

    const reversal = await prisma.paymentReversal.findUniqueOrThrow({
      where: { paymentId: posted.paymentId },
    })
    const novMoves = await reportsQueries.movements(owner, { from: novStart, to: decStart })
    expect(
      novMoves.some((m) => m.source === 'PAYMENT_REVERSAL' && m.sourceId === reversal.id),
    ).toBe(true)

    await prisma.event.update({ where: { id: event.id }, data: { sellerId: 'u-admin' } })
    const renamed = await reportsQueries.contractedSales(owner, { from: novStart, to: decStart })
    expect(renamed[0]?.sellerName).toBe('Admin')

    await prisma.commissionEntry.create({
      data: {
        eventId: event.id,
        beneficiaryUserId: 'u-seller',
        rateBps: 1000,
        kind: 'ACCRUAL',
        amount: 200_000n,
        baseAmount: 1_500_000n,
        sourceType: 'PAYMENT',
        sourceId: k(),
      },
    })

    const beforeNoise = await reportsQueries.operatingResults(owner, {
      from: novStart,
      to: decStart,
    })
    const collected = 0n
    expect(beforeNoise).toEqual([
      {
        eventId: event.id,
        eventDate: '2026-11-20',
        venueName: venue.name,
        customerName: customer.name,
        sellerName: 'Admin',
        collected,
        retained: 0n,
        expenses: 0n,
        commission: 200_000n,
        result: operatingResult({ collected, retained: 0n, expenses: 0n, commission: 200_000n }),
      },
    ])

    await registerExpense(owner, {
      idempotencyKey: k(),
      amount: '300',
      category: 'ADVERTISING',
      method: 'TRANSFER',
      concept: 'Anuncios',
    })
    await payCommission(owner, {
      idempotencyKey: k(),
      beneficiaryUserId: 'u-seller',
      amount: '200',
      method: 'CASH',
    })

    const afterNoise = await reportsQueries.operatingResults(owner, {
      from: novStart,
      to: decStart,
    })
    expect(afterNoise[0]?.expenses).toBe(beforeNoise[0]?.expenses)
    expect(afterNoise[0]?.commission).toBe(beforeNoise[0]?.commission)

    const inVenue = await reportsQueries.contractedSales(owner, {
      from: novStart,
      to: decStart,
      venueId: venue.id,
    })
    expect(inVenue.map((row) => row.eventId)).toEqual([event.id])

    await expect(
      reportsQueries.contractedSales(sellerOf(venue.id), { from: novStart, to: decStart }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })

    const other = await seedVenue({ name: 'Salón Norte' })
    await expect(
      reportsQueries.contractedSales(adminOf(other.id), {
        from: novStart,
        to: decStart,
        venueId: venue.id,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('el resultado operativo incluye un cancelado con anticipo retenido y omite un evento sin movimiento', async () => {
    const venue = await seedVenue()
    const kept = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-12' })
    await prisma.eventLine.create({
      data: {
        eventId: kept.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 1_000_000n,
        amount: 1_000_000n,
      },
    })
    await registerPayment(owner, kept.id, {
      idempotencyKey: k(),
      amount: '700.00',
      method: 'CASH',
      paidOn: '2026-11-02',
    })
    await prisma.event.update({ where: { id: kept.id }, data: { status: 'CANCELLED' } })
    await seedEvent(venue.id, { status: 'HOLD', eventDate: '2026-11-14' })

    const rows = await reportsQueries.operatingResults(owner, { from: novStart, to: decStart })
    expect(rows.map((r) => r.eventId)).toEqual([kept.id])
    expect(rows[0]?.collected).toBe(70_000n)
  })
  it('dos usuarias llamadas Ana son dos filas y el CSV no lleva sus ids', async () => {
    const venue = await seedVenue()
    await prisma.user.createMany({
      data: [
        { id: 'u-ana-1', name: 'Ana', email: 'ana1@x.test', role: 'SELLER' },
        { id: 'u-ana-2', name: 'Ana', email: 'ana2@x.test', role: 'SELLER' },
      ],
    })
    const first = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-10' })
    const second = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-12' })
    await prisma.event.update({ where: { id: first.id }, data: { sellerId: 'u-ana-1' } })
    await prisma.event.update({ where: { id: second.id }, data: { sellerId: 'u-ana-2' } })
    await prisma.eventLine.create({
      data: {
        eventId: first.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 100_00n,
        amount: 100_00n,
      },
    })
    await prisma.eventLine.create({
      data: {
        eventId: second.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: 200_00n,
        amount: 200_00n,
      },
    })

    const sales = await reportsQueries.contractedSales(owner, { from: novStart, to: decStart })
    expect(sales.map((row) => row.sellerId).sort()).toEqual(['u-ana-1', 'u-ana-2'])
    expect(salesBySeller(sales)).toEqual([
      { sellerId: 'u-ana-2', sellerName: 'Ana', events: 1, contracted: 200_00n },
      { sellerId: 'u-ana-1', sellerName: 'Ana', events: 1, contracted: 100_00n },
    ])

    const file = await buildExport(owner, 'ventas-por-vendedor', {
      from: '2026-11-01',
      to: '2026-11-30',
      today: '2026-10-26',
      timeZone: TZ,
    })
    expect(file.body).not.toContain('u-ana-1')
    expect(file.body).not.toContain('u-ana-2')
    expect(file.body.split('\r\n').filter((line) => line.startsWith('Ana;'))).toHaveLength(2)
  })
})
