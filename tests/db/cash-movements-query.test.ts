import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { addLocalDays, startOfLocalDay } from '@/lib/time'
import { reportsQueries } from '@/modules/reports/queries'
import { payCommission } from '@/usecases/pay-commission'
import { registerExpense } from '@/usecases/register-expense'
import { registerPayment } from '@/usecases/register-payment'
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
