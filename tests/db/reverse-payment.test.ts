import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { eventsService } from '@/modules/events/service'
import { registerPayment } from '@/usecases/register-payment'
import { reversePayment } from '@/usecases/reverse-payment'
import {
  adminOf,
  auditOf,
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })
const reverse = (reason = 'Se capturó dos veces') => ({ idempotencyKey: randomUUID(), reason })

async function heldEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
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
  return { venue, event }
}

describe('reversePayment', () => {
  beforeEach(resetScheduling)

  it('CA-4: REVERSED, el pago sigue listado, el cobrado baja y el REVERSAL es exacto; el estado no cambia', async () => {
    const { event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, pay('4500.00'))
    await reversePayment(owner, paymentId, reverse())
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      include: { reversal: true },
    })
    expect(payment.status).toBe('REVERSED')
    expect(payment.reversal).toMatchObject({ reason: 'Se capturó dos veces', byId: 'u-owner' })
    const sum = await prisma.payment.aggregate({
      where: { eventId: event.id, status: 'POSTED' },
      _sum: { amount: true },
    })
    expect(sum._sum.amount ?? 0n).toBe(0n)
    const entries = await prisma.commissionEntry.findMany({
      where: { eventId: event.id },
      orderBy: { createdAt: 'asc' },
    })
    expect(
      entries.map((e) => [
        e.kind,
        e.beneficiaryUserId,
        e.rateBps,
        e.baseAmount,
        e.amount,
        e.sourceType,
      ]),
    ).toEqual([
      ['ACCRUAL', 'u-seller', 1000, 450_000n, 45_000n, 'PAYMENT'],
      ['REVERSAL', 'u-seller', 1000, -450_000n, -45_000n, 'REVERSAL'],
    ])
    expect(entries[1]?.sourceId).toBe(payment.reversal?.id)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe(
      'CONFIRMED',
    )
    const audit = (await auditOf(event.id)).at(-1)
    expect(audit).toMatchObject({ action: 'payment.reverse', reason: 'Se capturó dos veces' })
  })

  it('misma clave repite; otra clave sobre un anulado → PAYMENT_REVERSED', async () => {
    const { event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, pay('1000.00'))
    const input = reverse()
    const first = await reversePayment(owner, paymentId, input)
    expect(await reversePayment(owner, paymentId, input)).toEqual(first)
    await expect(reversePayment(owner, paymentId, reverse())).rejects.toMatchObject({
      code: 'PAYMENT_REVERSED',
    })
    expect(await prisma.commissionEntry.count({ where: { kind: 'REVERSAL' } })).toBe(1)
  })

  it('CA-1: repetir la clave desde otro salón no filtra la respuesta guardada', async () => {
    const { event } = await heldEvent()
    const other = await seedVenue({ name: 'Otro' })
    const { paymentId } = await registerPayment(owner, event.id, pay('1000.00'))
    const input = reverse()
    const first = await reversePayment(owner, paymentId, input)
    await expect(reversePayment(adminOf(other.id), paymentId, input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect(await prisma.paymentReversal.count()).toBe(1)
    const stored = await prisma.idempotencyRecord.findUniqueOrThrow({
      where: { scope_key: { scope: 'payment.reverse', key: input.idempotencyKey } },
    })
    expect(stored.responseJson).toEqual(first)
  })

  it('permisos: V no anula; A de otro salón tampoco (CA-1); pago inexistente → NotFound', async () => {
    const { venue, event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, pay('1000.00'))
    const other = await seedVenue({ name: 'Otro' })
    await expect(reversePayment(sellerOf(venue.id), paymentId, reverse())).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(reversePayment(adminOf(other.id), paymentId, reverse())).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(reversePayment(owner, 'no-existe', reverse())).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('CA-12 (pagos y anulación): la anulación usa beneficiario y tasa de origen aunque el vendedor cambió', async () => {
    const { venue, event } = await heldEvent()
    await prisma.user.create({
      data: {
        id: 's2',
        name: 'Vendedor 2',
        email: 's2@x.test',
        role: 'SELLER',
        defaultCommissionBps: 800,
      },
    })
    await prisma.userVenueAssignment.create({ data: { userId: 's2', venueId: venue.id } })
    const p1 = await registerPayment(owner, event.id, pay('10000.00'))
    await eventsService.changeSeller(owner, event.id, {
      sellerId: 's2',
      reason: 'Reparto de cartera',
    })
    await registerPayment(owner, event.id, pay('7000.00'))
    await reversePayment(owner, p1.paymentId, reverse())
    await registerPayment(owner, event.id, pay('3000.00'))
    const entries = await prisma.commissionEntry.findMany({
      where: { eventId: event.id },
      orderBy: { createdAt: 'asc' },
    })
    expect(entries.map((e) => [e.kind, e.beneficiaryUserId, e.baseAmount, e.amount])).toEqual([
      ['ACCRUAL', 'u-seller', 1_000_000n, 100_000n],
      ['ACCRUAL', 's2', 500_000n, 40_000n],
      ['REVERSAL', 'u-seller', -1_000_000n, -100_000n],
      ['ACCRUAL', 's2', 300_000n, 24_000n],
    ])
  })
})
