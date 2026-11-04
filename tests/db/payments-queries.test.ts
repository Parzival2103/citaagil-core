import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { paymentsQueries } from '@/modules/payments/queries'
import { settingsService } from '@/modules/settings/service'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { voidRefund } from '@/usecases/void-refund'
import {
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })

async function heldEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, {
    eventDate: '2030-03-20',
    holdExpiresAt: new Date(Date.now() + 3_600_000),
  })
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

describe('paymentsQueries.forEvent', () => {
  beforeEach(async () => {
    await resetScheduling()
    // Estas pruebas razonan con el anticipo histórico del 30 % y 7 días; se fijan aquí
    // para no depender de los valores de fábrica.
    await settingsService.updateSettings(owner, {
      depositRuleType: 'PERCENT',
      depositRuleValue: '3000',
      settlementDaysBefore: 7,
      sellerMaxDiscountBps: 0,
    })
  })

  it('saldo con pagos vigentes y anulados, lista con quién registró y la anulación', async () => {
    const { event } = await heldEvent()
    const a = await registerPayment(owner, event.id, pay('1000.00'))
    await registerPayment(owner, event.id, pay('500.00'))
    await reversePayment(owner, a.paymentId, { idempotencyKey: randomUUID(), reason: 'Duplicado' })
    const { money, payments, timeZone } = await paymentsQueries.forEvent(owner, event.id)
    expect(timeZone).toBe('America/Tijuana')
    expect(money.balance).toEqual({
      contracted: 1_500_000n,
      collected: 50_000n,
      exigible: 1_500_000n,
      pending: 1_450_000n,
      credit: 0n,
    })
    expect(money.minDeposit).toBe(450_000n)
    expect(
      payments.map((p) => [p.amount, p.status, p.registeredByName, p.reversal?.reason ?? null]),
    ).toEqual([
      [100_000n, 'REVERSED', 'Dueña', 'Duplicado'],
      [50_000n, 'POSTED', 'Dueña', null],
    ])
  })

  it('indicadores: confirmado sin anticipo y fecha límite de liquidación', async () => {
    const { event } = await heldEvent()
    await confirmWithoutDeposit(owner, event.id, { reason: 'Cliente de confianza' })
    const { money } = await paymentsQueries.forEvent(
      owner,
      event.id,
      new Date('2030-03-14T20:00:00Z'),
    )
    expect(money.indicators).toMatchObject({
      anticipoInsuficiente: true,
      settleBy: '2030-03-13',
      liquidacionVencida: true,
    })
  })

  it('apartado vencido con abono', async () => {
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, pay('1000.00'))
    await prisma.event.update({
      where: { id: event.id },
      data: { holdExpiresAt: new Date(Date.now() - 1_000) },
    })
    expect(
      (await paymentsQueries.forEvent(owner, event.id)).money.indicators.apartadoVencidoConAbono,
    ).toBe(true)
  })

  it('CA-1: fuera de alcance → Forbidden; inexistente → NotFound', async () => {
    const { event } = await heldEvent()
    const other = await seedVenue({ name: 'Otro' })
    await expect(paymentsQueries.forEvent(sellerOf(other.id), event.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(paymentsQueries.forEvent(owner, 'no-existe')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('las devoluciones aparecen bajo su pago, restan del cobrado y del disponible', async () => {
    const { event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, pay('2000.00'))
    const r1 = await registerRefund(owner, paymentId, {
      idempotencyKey: randomUUID(),
      amount: '500.00',
      method: 'TRANSFER',
      reason: 'Ajuste',
    })
    await registerRefund(owner, paymentId, {
      idempotencyKey: randomUUID(),
      amount: '300.00',
      method: 'CASH',
      reason: 'Otro ajuste',
    })
    await voidRefund(owner, r1.refundId, { idempotencyKey: randomUUID(), reason: 'No se hizo' })
    const { money, payments } = await paymentsQueries.forEvent(owner, event.id)
    expect(money.balance.collected).toBe(170_000n)
    expect(payments[0]?.available).toBe(170_000n)
    expect(payments[0]?.refunds.map((r) => [r.amount, r.status, r.void?.reason ?? null])).toEqual([
      [50_000n, 'VOIDED', 'No se hizo'],
      [30_000n, 'POSTED', null],
    ])
  })

  it('listForCustomer: solo pagos de eventos en el alcance del usuario (D-20)', async () => {
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, pay('1000.00'))
    const otherVenue = await seedVenue({ name: 'Salón Norte' })
    const otherEvent = await seedHeldEvent(otherVenue.id, {
      eventDate: '2030-04-10',
      holdExpiresAt: new Date(Date.now() + 3_600_000),
    })
    await prisma.event.update({
      where: { id: otherEvent.id },
      data: { customerId: event.customerId },
    })
    await registerPayment(owner, otherEvent.id, pay('700.00'))
    const amounts = (await paymentsQueries.listForCustomer(owner, event.customerId)).map(
      (p) => p.amount,
    )
    expect(amounts.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))).toEqual([70_000n, 100_000n])
    const seller = sellerOf(event.venueId)
    const visible = await paymentsQueries.listForCustomer(seller, event.customerId)
    expect(visible.map((p) => [p.amount, p.eventId])).toEqual([[100_000n, event.id]])
  })
})
