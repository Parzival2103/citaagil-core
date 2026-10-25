import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { addLocalDays, startOfLocalDay } from '@/lib/time'
import { movementSign, type CashSource } from '@/modules/reports/domain/cash'
import { reportsQueries } from '@/modules/reports/queries'
import { payCommission } from '@/usecases/pay-commission'
import { registerExpense } from '@/usecases/register-expense'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { voidCommissionPayment } from '@/usecases/void-commission-payment'
import { voidExpense } from '@/usecases/void-expense'
import { voidRefund } from '@/usecases/void-refund'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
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
const novStart = startOfLocalDay(addLocalDays('2026-10-01', 31), TZ)
const decStart = startOfLocalDay(addLocalDays('2026-11-01', 30), TZ)

let octPaymentId: string

async function seedOctoberFixtures() {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-20' })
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

  const posted = await registerPayment(owner, event.id, {
    idempotencyKey: k(),
    amount: '2000.00',
    method: 'CASH',
    paidOn: '2026-10-15',
  })
  octPaymentId = posted.paymentId

  const proof = await stageTestProof(owner)
  await registerPayment(owner, event.id, {
    idempotencyKey: k(),
    amount: '500.00',
    method: 'TRANSFER',
    proofId: proof.proofId,
    paidOn: '2026-10-16',
  })

  await registerExpense(owner, {
    idempotencyKey: k(),
    amount: '300',
    category: 'ADVERTISING',
    method: 'TRANSFER',
    concept: 'Anuncios generales',
    spentOn: '2026-10-20',
  })

  await payCommission(owner, {
    idempotencyKey: k(),
    beneficiaryUserId: 'u-seller',
    amount: '200',
    method: 'CASH',
    paidOn: '2026-10-22',
  })

  return { venue, event }
}

async function reverseTheOctoberPayment() {
  await prisma.payment.update({
    where: { id: octPaymentId },
    data: { status: 'REVERSED' },
  })
  await prisma.paymentReversal.create({
    data: {
      paymentId: octPaymentId,
      reason: 'Anulación en noviembre',
      byId: 'u-owner',
      at: startOfLocalDay(addLocalDays('2026-11-01', 4), TZ),
    },
  })
}

describe('reportsQueries (caja)', { concurrent: false }, () => {
  beforeEach(async () => {
    await resetScheduling()
    await seedOctoberFixtures()
  })
  afterEach(removeTestProofFiles)

  it('octubre no cambia cuando la anulación cae en noviembre', async () => {
    const oct = await reportsQueries.monthTotals(owner, { from: octStart, to: novStart })
    await reverseTheOctoberPayment()
    const octAfter = await reportsQueries.monthTotals(owner, { from: octStart, to: novStart })
    expect(octAfter.net).toBe(oct.net)
    const nov = await reportsQueries.movements(owner, { from: novStart, to: decStart })
    expect(nov.some((m) => m.source === 'PAYMENT_REVERSAL')).toBe(true)
  })

  it('el administrador no ve el gasto general ni el pago de comisión', async () => {
    const venue = await prisma.venue.findFirstOrThrow()
    const rows = await reportsQueries.movements(adminOf(venue.id), { from: octStart, to: novStart })
    expect(rows.every((r) => r.venueId === venue.id)).toBe(true)
    expect(rows.some((r) => r.source === 'COMMISSION_PAYMENT' || r.venueId === null)).toBe(false)
  })

  it('un abono en revisión no es movimiento', async () => {
    const rows = await reportsQueries.movements(owner, { from: octStart, to: novStart })
    expect(rows.filter((r) => r.source === 'PAYMENT')).toHaveLength(1)
  })

  it('el vendedor no puede leer la caja', async () => {
    const venue = await prisma.venue.findFirstOrThrow()
    await expect(
      reportsQueries.movements(sellerOf(venue.id), { from: octStart, to: novStart }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('CA-13: un PAYMENT por abono y el daily de ese día cuadra', async () => {
    const dayStart = startOfLocalDay('2026-10-15', TZ)
    const dayEnd = startOfLocalDay(addLocalDays('2026-10-15', 1), TZ)
    const rows = await reportsQueries.daily(owner, { from: dayStart, to: dayEnd })
    const payments = rows.filter((r) => r.source === 'PAYMENT')
    expect(payments).toHaveLength(1)
    expect(payments[0]?.signedAmount).toBe(200_000n)
    const sum = rows.reduce((acc, r) => acc + r.signedAmount, 0n)
    expect(sum).toBe(200_000n)
  })
})

describe('fórmula de caja por método', () => {
  beforeEach(resetScheduling)

  it('la suma firmada por método cuadra con los hechos y los signos de anulación', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-20' })
    const cashPayment = await registerPayment(owner, event.id, {
      idempotencyKey: k(),
      amount: '1000',
      method: 'CASH',
      paidOn: '2026-10-05',
    })
    const reversed = await registerPayment(owner, event.id, {
      idempotencyKey: k(),
      amount: '100',
      method: 'CASH',
      paidOn: '2026-10-06',
    })
    await reversePayment(owner, reversed.paymentId, {
      idempotencyKey: k(),
      reason: 'Captura duplicada',
    })
    const refund = await registerRefund(owner, cashPayment.paymentId, {
      idempotencyKey: k(),
      amount: '200',
      method: 'CASH',
      refundedOn: '2026-10-08',
      reason: 'Se quitó un extra',
    })
    await voidRefund(owner, refund.refundId, {
      idempotencyKey: k(),
      reason: 'La devolución no procedía',
    })
    await registerExpense(owner, {
      idempotencyKey: k(),
      amount: '300',
      category: 'MAINTENANCE',
      method: 'CASH',
      concept: 'Foco del salón',
      venueId: venue.id,
      spentOn: '2026-10-10',
    })
    await registerExpense(owner, {
      idempotencyKey: k(),
      amount: '80',
      category: 'SUPPLIES',
      method: 'TRANSFER',
      concept: 'Insumos',
      venueId: venue.id,
      spentOn: '2026-10-11',
    })
    const voidedExpense = await registerExpense(owner, {
      idempotencyKey: k(),
      amount: '150',
      category: 'UTILITIES',
      method: 'TRANSFER',
      concept: 'Luz',
      venueId: venue.id,
      spentOn: '2026-10-12',
    })
    await voidExpense(owner, voidedExpense.expenseId, {
      idempotencyKey: k(),
      reason: 'Importe equivocado',
    })
    await registerExpense(owner, {
      idempotencyKey: k(),
      amount: '40',
      category: 'OTHER',
      method: 'OTHER',
      concept: 'Caja chica',
      venueId: venue.id,
      spentOn: '2026-10-13',
    })
    await prisma.commissionEntry.create({
      data: {
        eventId: event.id,
        beneficiaryUserId: 'u-seller',
        rateBps: 1000,
        kind: 'ACCRUAL',
        amount: 20_000n,
        baseAmount: 100_000n,
        sourceType: 'PAYMENT',
        sourceId: k(),
      },
    })
    await payCommission(owner, {
      idempotencyKey: k(),
      beneficiaryUserId: 'u-seller',
      amount: '100',
      method: 'CASH',
      paidOn: '2026-10-14',
    })
    const voidedCommission = await payCommission(owner, {
      idempotencyKey: k(),
      beneficiaryUserId: 'u-seller',
      amount: '50',
      method: 'OTHER',
      paidOn: '2026-10-15',
    })
    await voidCommissionPayment(owner, voidedCommission.paymentId, {
      idempotencyKey: k(),
      reason: 'Se pagó de más',
    })

    const from = startOfLocalDay('2020-01-01', TZ)
    const to = startOfLocalDay('2035-01-01', TZ)
    const rows = await reportsQueries.movements(owner, { from, to })
    const view = { CASH: 0n, TRANSFER: 0n, OTHER: 0n }
    for (const row of rows) view[row.method] += row.signedAmount

    const formulaRows = await prisma.$queryRaw<{ method: string; total: string }[]>`
      SELECT method, SUM(signed)::bigint::text AS total
      FROM (
        SELECT method::text AS method, amount AS signed
        FROM payments
        WHERE status::text IN ('POSTED', 'REVERSED')
          AND paid_at >= ${from} AND paid_at < ${to}
        UNION ALL
        SELECT p.method::text, -p.amount
        FROM payment_reversals r
        JOIN payments p ON p.id = r.payment_id
        WHERE r.at >= ${from} AND r.at < ${to}
        UNION ALL
        SELECT method::text, -amount
        FROM refunds
        WHERE status::text IN ('POSTED', 'VOIDED')
          AND refunded_at >= ${from} AND refunded_at < ${to}
        UNION ALL
        SELECT f.method::text, f.amount
        FROM refund_voids v
        JOIN refunds f ON f.id = v.refund_id
        WHERE v.at >= ${from} AND v.at < ${to}
        UNION ALL
        SELECT method::text, -amount
        FROM expenses
        WHERE status::text IN ('POSTED', 'VOIDED')
          AND spent_at >= ${from} AND spent_at < ${to}
        UNION ALL
        SELECT x.method::text, x.amount
        FROM expense_voids v
        JOIN expenses x ON x.id = v.expense_id
        WHERE v.at >= ${from} AND v.at < ${to}
        UNION ALL
        SELECT method::text, -amount
        FROM commission_payments
        WHERE status::text IN ('POSTED', 'VOIDED')
          AND paid_at >= ${from} AND paid_at < ${to}
        UNION ALL
        SELECT c.method::text, c.amount
        FROM commission_payment_voids v
        JOIN commission_payments c ON c.id = v.commission_payment_id
        WHERE v.at >= ${from} AND v.at < ${to}
      ) facts
      GROUP BY method
      ORDER BY method`

    const formula = Object.fromEntries(formulaRows.map((row) => [row.method, BigInt(row.total)]))
    expect(view).toEqual({
      CASH: 60_000n,
      TRANSFER: -8_000n,
      OTHER: -4_000n,
    })
    expect(formula).toEqual(view)

    const signed = (source: CashSource, amount: bigint) => {
      const hit = rows.filter(
        (row) =>
          row.source === source &&
          (row.signedAmount < 0n ? -row.signedAmount : row.signedAmount) === amount,
      )
      expect(hit).toHaveLength(1)
      expect(hit[0]?.signedAmount).toBe(BigInt(movementSign(source)) * amount)
    }
    signed('REFUND', 20_000n)
    signed('REFUND_VOID', 20_000n)
    signed('EXPENSE_VOID', 15_000n)
    signed('COMMISSION_PAYMENT_VOID', 5_000n)
  })
})
