import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { localToInstant } from '@/lib/time'
import { registerPayment } from '@/usecases/register-payment'
import { testDatabaseUrl } from '../helpers/db'
import {
  auditOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
  TZ,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const pay = (amount: string, extra: Record<string, unknown> = {}) => ({
  idempotencyKey: randomUUID(),
  amount,
  method: 'CASH' as const,
  ...extra,
})

/** HOLD vigente en salón FULL_DAY, vendedora u-seller a 1000 bps, contratado 15 000.00 (30 % = 4 500.00). */
async function heldEvent(contracted = 1_500_000n) {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  if (contracted > 0n) {
    await prisma.eventLine.create({
      data: {
        eventId: event.id,
        kind: 'BASE',
        description: 'Renta',
        unitAmount: contracted,
        amount: contracted,
      },
    })
  }
  return { venue, event }
}

describe('registerPayment', () => {
  beforeEach(resetScheduling)

  it('abono bajo el anticipo: sigue HOLD, un Payment POSTED y su ACCRUAL', async () => {
    const { venue, event } = await heldEvent()
    const result = await registerPayment(sellerOf(venue.id), event.id, pay('1000.00'))
    expect(result).toMatchObject({ confirmed: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: result.paymentId } })
    expect(payment).toMatchObject({
      amount: 100_000n,
      method: 'CASH',
      status: 'POSTED',
      registeredById: 'u-seller',
    })
    const entries = await prisma.commissionEntry.findMany({ where: { eventId: event.id } })
    expect(
      entries.map((e) => [
        e.kind,
        e.beneficiaryUserId,
        e.rateBps,
        e.baseAmount,
        e.amount,
        e.sourceType,
        e.sourceId,
      ]),
    ).toEqual([['ACCRUAL', 'u-seller', 1000, 100_000n, 10_000n, 'PAYMENT', result.paymentId]])
  })

  it('el abono que alcanza el anticipo confirma en la misma transacción (§3.2)', async () => {
    const { event } = await heldEvent()
    const result = await registerPayment(owner, event.id, pay('4500.00'))
    expect(result.confirmed).toBe(true)
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after).toMatchObject({ status: 'CONFIRMED', holdExpiresAt: null })
    // Misma transacción: se comparan sin orden (los id UUIDv7 no garantizan el orden dentro del mismo ms).
    expect((await auditOf(event.id)).map((a) => a.action).sort()).toEqual([
      'event.confirm',
      'payment.register',
    ])
  })

  it('la regla de anticipo del salón gana sobre la de Settings', async () => {
    const { venue, event } = await heldEvent()
    await prisma.venue.update({
      where: { id: venue.id },
      data: { depositRuleType: 'FIXED', depositRuleValue: 100_000n },
    })
    expect((await registerPayment(owner, event.id, pay('1000.00'))).confirmed).toBe(true)
  })

  it('con contratado 0 ningún abono confirma (decisión 5)', async () => {
    const { event } = await heldEvent(0n)
    expect((await registerPayment(owner, event.id, pay('5000.00'))).confirmed).toBe(false)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('CA-4: misma clave y payload → un efecto y la misma respuesta; importe distinto → IDEMPOTENCY_MISMATCH', async () => {
    const { event } = await heldEvent()
    const input = pay('1000.00')
    const first = await registerPayment(owner, event.id, input)
    expect(await registerPayment(owner, event.id, input)).toEqual(first)
    await expect(
      registerPayment(owner, event.id, { ...input, amount: '1000.01' }),
    ).rejects.toMatchObject({
      code: 'IDEMPOTENCY_MISMATCH',
    })
    expect(await prisma.payment.count({ where: { eventId: event.id } })).toBe(1)
    expect(
      await prisma.commissionEntry.count({ where: { eventId: event.id, kind: 'ACCRUAL' } }),
    ).toBe(1)
  })

  it('CA-1: repetir la clave desde otro salón no filtra la respuesta guardada', async () => {
    const { event } = await heldEvent()
    const other = await seedVenue({ name: 'Otro' })
    const input = pay('1000.00')
    const first = await registerPayment(owner, event.id, input)
    await expect(registerPayment(sellerOf(other.id), event.id, input)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect(await prisma.payment.count({ where: { eventId: event.id } })).toBe(1)
    const stored = await prisma.idempotencyRecord.findUniqueOrThrow({
      where: { scope_key: { scope: 'payment.register', key: input.idempotencyKey } },
    })
    expect(stored.responseJson).toEqual(first)
  })

  it('estados: DRAFT no; HOLD vencido según rol; CANCELLED solo P/A hasta el cargo pendiente', async () => {
    const venue = await seedVenue()
    const draft = await seedEvent(venue.id, { eventDate: '2030-04-01' })
    await expect(registerPayment(owner, draft.id, pay('100.00'))).rejects.toMatchObject({
      code: 'PAYMENT_NOT_ALLOWED_IN_STATE',
    })

    const expired = await seedHeldEvent(venue.id, {
      eventDate: '2030-04-02',
      holdExpiresAt: new Date(Date.now() - 1_000),
    })
    await expect(
      registerPayment(sellerOf(venue.id), expired.id, pay('100.00')),
    ).rejects.toMatchObject({ code: 'HOLD_EXPIRED_ADMIN_REQUIRED' })
    await expect(registerPayment(owner, expired.id, pay('100.00'))).rejects.toMatchObject({
      code: 'HOLD_EXPIRED_USE_EXTEND',
    })

    const cancelled = await seedEvent(venue.id, { eventDate: '2030-04-03', status: 'CANCELLED' })
    await prisma.event.update({
      where: { id: cancelled.id },
      data: { cancellationChargeAmount: 200_000n },
    })
    await expect(
      registerPayment(sellerOf(venue.id), cancelled.id, pay('100.00')),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(registerPayment(owner, cancelled.id, pay('2000.01'))).rejects.toMatchObject({
      code: 'AMOUNT_EXCEEDS_PENDING',
      field: 'amount',
    })
    expect((await registerPayment(owner, cancelled.id, pay('2000.00'))).confirmed).toBe(false)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: cancelled.id } })).status).toBe(
      'CANCELLED',
    )
  })

  it('fecha efectiva: P/A con fecha pasada (12:00 locales); V no; nadie futura; importe 0 no', async () => {
    const { venue, event } = await heldEvent()
    const past = await registerPayment(owner, event.id, pay('100.00', { paidOn: '2026-01-15' }))
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { id: past.paymentId } })).paidAt,
    ).toEqual(localToInstant('2026-01-15', '12:00', TZ))
    await expect(
      registerPayment(sellerOf(venue.id), event.id, pay('100.00', { paidOn: '2026-01-15' })),
    ).rejects.toMatchObject({
      code: 'PAID_AT_INVALID',
    })
    await expect(
      registerPayment(owner, event.id, pay('100.00', { paidOn: '2099-01-01' })),
    ).rejects.toMatchObject({
      code: 'PAID_AT_INVALID',
    })
    await expect(registerPayment(owner, event.id, pay('0'))).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'amount',
    })
  })

  it('CA-1 y CA-23: fuera de alcance y actor de sistema → Forbidden', async () => {
    const { event } = await heldEvent()
    const other = await seedVenue({ name: 'Otro' })
    await expect(
      registerPayment(sellerOf(other.id), event.id, pay('100.00')),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      registerPayment(systemCtx('worker:holds.expire'), event.id, pay('100.00')),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    expect(await prisma.payment.count()).toBe(0)
  })

  it('CA-16 (a): dos abonos simultáneos que juntos alcanzan el anticipo → una sola confirmación', async () => {
    const { event } = await heldEvent()
    await prisma.settings.update({
      where: { id: 1 },
      data: { depositRuleType: 'FIXED', depositRuleValue: 500_000n },
    })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const a = registerPayment(owner, event.id, pay('3000.00'))
      await waitForLockWait(observer, 1)
      const b = registerPayment(owner, event.id, pay('3000.00'))
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      const results = [await a, await b]
      expect(results.map((r) => r.confirmed)).toEqual([false, true])
    } finally {
      await holder.end()
      await observer.end()
    }
    expect((await auditOf(event.id)).filter((r) => r.action === 'event.confirm')).toHaveLength(1)
    const accruals = await prisma.commissionEntry.findMany({
      where: { eventId: event.id, kind: 'ACCRUAL' },
    })
    expect(accruals.map((e) => e.baseAmount)).toEqual([300_000n, 300_000n])
  })
})
