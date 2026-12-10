import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { addLocalDays, instantToLocal, startOfLocalDay, type LocalDate } from '@/lib/time'
import { lensQueries } from '@/modules/reports/lens'
import { reportsQueries } from '@/modules/reports/queries'
import { registerPayment } from '@/usecases/register-payment'
import { settleGuarantee } from '@/usecases/settle-guarantee'
import { voidGuarantee } from '@/usecases/void-guarantee'
import { voidGuaranteeSettlement } from '@/usecases/void-guarantee-settlement'
import { guaranteeEvent, receive } from '../helpers/guarantee-seed'
import { removeTestProofFiles } from '../helpers/proofs-seed'
import { owner, resetScheduling, sellerOf, TZ } from '../helpers/scheduling-seed'

const key = () => ({ idempotencyKey: randomUUID() })
const daysAgo = (days: number) => addLocalDays(instantToLocal(new Date(), TZ).date, -days)
const localDate = (instant: Date) => instantToLocal(instant, TZ).date

function movements() {
  return prisma.$queryRaw<
    { source: string; signed_amount: bigint; method: string; effective_at: Date }[]
  >`SELECT source, signed_amount, method, effective_at FROM cash_movements
    ORDER BY recorded_at, source`
}

/** El mes completo de la fecha del evento. */
function monthOf(date: string) {
  const first = `${date.slice(0, 7)}-01` as LocalDate
  const next = `${addLocalDays(first, 31).slice(0, 7)}-01` as LocalDate
  return { from: startOfLocalDay(first, TZ), to: startOfLocalDay(next, TZ) }
}

beforeEach(resetScheduling)
afterEach(removeTestProofFiles)

describe('la garantía en caja (CA-31 g)', () => {
  it('entra al recibirse, sale al devolverse y cada anulación la compensa en su fecha', async () => {
    const { event } = await guaranteeEvent()
    const { guaranteeId } = await receive(owner, event.id, { paidOn: daysAgo(40) })
    const { settlementId } = await settleGuarantee(owner, guaranteeId, {
      ...key(),
      retained: '300',
      reason: 'Vidrio roto',
      method: 'TRANSFER',
      settledOn: daysAgo(10),
    })
    const before = await movements()
    expect(before.map((m) => [m.source, m.signed_amount, m.method])).toEqual([
      ['GUARANTEE', 100_000n, 'CASH'],
      ['GUARANTEE_REFUND', -70_000n, 'TRANSFER'],
    ])
    expect(before.map((m) => localDate(m.effective_at))).toEqual([daysAgo(40), daysAgo(10)])

    await voidGuaranteeSettlement(owner, settlementId, { ...key(), reason: 'Mal capturada' })
    await voidGuarantee(owner, guaranteeId, { ...key(), reason: 'Mal capturada' })
    const after = await movements()
    expect(
      after.slice(2).map((m) => [m.source, m.signed_amount, localDate(m.effective_at)]),
    ).toEqual([
      ['GUARANTEE_REFUND_VOID', 70_000n, daysAgo(0)],
      ['GUARANTEE_VOID', -100_000n, daysAgo(0)],
    ])
    expect(after.reduce((sum, m) => sum + m.signed_amount, 0n)).toBe(0n)
  })

  it('por revisar no mueve caja', async () => {
    const { venue, event } = await guaranteeEvent()
    await receive(sellerOf(venue.id), event.id, { method: 'TRANSFER' })
    expect(await movements()).toEqual([])
  })

  it('retener todo deja solo la entrada', async () => {
    const { event } = await guaranteeEvent()
    const { guaranteeId } = await receive(owner, event.id)
    await settleGuarantee(owner, guaranteeId, { ...key(), retained: '1000', reason: 'Daño total' })
    expect((await movements()).map((m) => m.source)).toEqual(['GUARANTEE'])
  })
})

describe('la retención en el resultado (CA-31 g)', () => {
  it('suma en el mes del evento sin tocar cobrado, comisión, saldo ni venta', async () => {
    const { event } = await guaranteeEvent()
    await registerPayment(owner, event.id, { ...key(), amount: '500', method: 'CASH' })
    const range = monthOf(event.eventDate)
    const today = daysAgo(0)
    const snapshot = async () => ({
      lens: (await lensQueries.month(owner, range)).lens,
      pending: await reportsQueries.pendingCollection(owner, { today, timeZone: TZ }),
      sales: await reportsQueries.contractedSales(owner, range),
      commissions: await prisma.commissionEntry.count(),
    })
    const before = await snapshot()

    const { guaranteeId } = await receive(owner, event.id)
    await settleGuarantee(owner, guaranteeId, {
      ...key(),
      retained: '300',
      reason: 'Vidrio roto',
      method: 'CASH',
    })
    const after = await snapshot()

    expect(after.lens.retained).toBe(30_000n)
    expect(after.lens.collected).toBe(before.lens.collected)
    expect(after.lens.otherMonths).toBe(before.lens.otherMonths)
    expect(after.lens.result).toBe((before.lens.result ?? 0n) + 30_000n)
    expect(after.pending).toEqual(before.pending)
    expect(after.sales).toEqual(before.sales)
    expect(after.commissions).toBe(before.commissions)
    expect(await reportsQueries.operatingResults(owner, range)).toMatchObject([
      { eventId: event.id, collected: 50_000n, retained: 30_000n },
    ])
  })

  it('un apartado que después venció sigue contando su retención, una sola vez', async () => {
    const { event } = await guaranteeEvent()
    const { guaranteeId } = await receive(owner, event.id)
    await settleGuarantee(owner, guaranteeId, {
      ...key(),
      retained: '300',
      reason: 'Vidrio roto',
      method: 'CASH',
    })
    await prisma.occupancy.deleteMany({ where: { eventId: event.id } })
    await prisma.event.update({ where: { id: event.id }, data: { status: 'EXPIRED' } })

    const range = monthOf(event.eventDate)
    const { lens } = await lensQueries.month(owner, range)
    expect(lens.retained).toBe(30_000n)
    expect(await reportsQueries.operatingResults(owner, range)).toMatchObject([
      { eventId: event.id, collected: 0n, retained: 30_000n, result: 30_000n },
    ])
  })
})
