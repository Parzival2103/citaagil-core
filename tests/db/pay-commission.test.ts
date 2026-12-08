import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { commissionsService } from '@/modules/commissions/service'
import { payCommission } from '@/usecases/pay-commission'
import { voidCommissionPayment } from '@/usecases/void-commission-payment'
import { adminOf, owner, resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

const k = () => randomUUID()

async function seedAccrual(amount: bigint) {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-01-17' })
  await prisma.commissionEntry.create({
    data: {
      eventId: event.id,
      beneficiaryUserId: 'u-seller',
      rateBps: 800,
      kind: 'ACCRUAL',
      amount,
      baseAmount: 300_000n,
      sourceType: 'PAYMENT',
      sourceId: randomUUID(),
    },
  })
}

describe('payCommission', () => {
  beforeEach(resetScheduling)

  it('paga una parte, rechaza el exceso y la misma clave no duplica', async () => {
    await seedAccrual(24_000n)
    const p1 = k()
    const paid = await payCommission(owner, {
      idempotencyKey: p1,
      beneficiaryUserId: 'u-seller',
      amount: '200',
      method: 'CASH',
    })
    expect(paid.balance).toBe('4000')
    const again = await payCommission(owner, {
      idempotencyKey: p1,
      beneficiaryUserId: 'u-seller',
      amount: '200',
      method: 'CASH',
    })
    expect(again.paymentId).toBe(paid.paymentId)
    await expect(
      payCommission(owner, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-seller',
        amount: '40',
        method: 'CASH',
      }),
    ).resolves.toMatchObject({ balance: '0' })
    await expect(
      payCommission(owner, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-seller',
        amount: '1',
        method: 'CASH',
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' })
  })

  it('anular el pago devuelve el saldo y deja el pago', async () => {
    await seedAccrual(24_000n)
    const paid = await payCommission(owner, {
      idempotencyKey: k(),
      beneficiaryUserId: 'u-seller',
      amount: '240',
      method: 'CASH',
    })
    await voidCommissionPayment(owner, paid.paymentId, {
      idempotencyKey: k(),
      reason: 'Se pagó a otra persona',
    })
    expect(await withTx((tx) => commissionsService.split(tx, 'u-seller', new Date()))).toEqual({
      available: 24_000n,
      pending: 0n,
    })
    const row = await prisma.commissionPayment.findUniqueOrThrow({ where: { id: paid.paymentId } })
    expect(row.status).toBe('VOIDED')
  })

  it('misma clave y otro importe → IDEMPOTENCY_MISMATCH y no inserta otro pago', async () => {
    await seedAccrual(24_000n)
    const key = k()
    await payCommission(owner, {
      idempotencyKey: key,
      beneficiaryUserId: 'u-seller',
      amount: '100',
      method: 'CASH',
    })
    await expect(
      payCommission(owner, {
        idempotencyKey: key,
        beneficiaryUserId: 'u-seller',
        amount: '200',
        method: 'CASH',
      }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
    expect(await prisma.commissionPayment.count()).toBe(1)
  })

  it('D-36: no paga lo de un evento que todavía no ocurre ni lo de uno cancelado', async () => {
    await seedAccrual(24_000n)
    const attempt = () =>
      payCommission(owner, {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-seller',
        amount: '240',
        method: 'CASH',
      })
    await prisma.event.updateMany({ data: { eventDate: '2030-03-16' } })
    await expect(attempt()).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' })
    await prisma.event.updateMany({ data: { eventDate: '2026-01-17', status: 'CANCELLED' } })
    await expect(attempt()).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' })
    expect(await prisma.commissionPayment.count()).toBe(0)
  })

  it('el administrador no puede pagar comisión', async () => {
    await seedAccrual(24_000n)
    const venue = await seedVenue({ name: 'Admin venue' })
    await expect(
      payCommission(adminOf(venue.id), {
        idempotencyKey: k(),
        beneficiaryUserId: 'u-seller',
        amount: '100',
        method: 'CASH',
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
