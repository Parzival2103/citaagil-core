import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prisma } from '@/lib/db'
import type { PlanName } from '@/lib/plan'
import { addLocalDays, startOfLocalDay } from '@/lib/time'
import { lensQueries } from '@/modules/reports/lens'
import { reportsQueries } from '@/modules/reports/queries'
import { registerExpense } from '@/usecases/register-expense'
import { registerPayment } from '@/usecases/register-payment'
import {
  TZ,
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

// Mismo mecanismo que `catalog-public.test.ts`: el plan activo se cambia sin reimportar `env`.
const active = { name: 'max' as PlanName }
vi.mock('@/lib/plan', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plan')>('@/lib/plan')
  return {
    ...actual,
    currentPlan: () =>
      actual.resolvePlan(
        active.name === 'starter'
          ? { PLAN: 'starter', MAX_VENUES: 1, MAX_USERS: 3 }
          : active.name === 'plus'
            ? { PLAN: 'plus', MAX_VENUES: 3, MAX_USERS: 8 }
            : { PLAN: 'max', MAX_VENUES: 5, MAX_USERS: 20 },
      ),
  }
})

const k = () => randomUUID()
const novStart = startOfLocalDay('2026-11-01', TZ)
const decStart = startOfLocalDay(addLocalDays('2026-11-01', 30), TZ)
const janStart = startOfLocalDay('2027-01-01', TZ)
const nov = { from: novStart, to: decStart }

/** Línea base: sin ella `registerPayment` rechaza el abono por exceder el saldo. */
async function contract(eventId: string, cents: bigint) {
  await prisma.eventLine.create({
    data: {
      eventId,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: cents,
      amount: cents,
    },
  })
}

async function seedScenario() {
  const venue = await seedVenue()

  // A: evento de noviembre con un anticipo en octubre y un abono en noviembre.
  const a = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-20' })
  await contract(a.id, 500_000n)
  await registerPayment(owner, a.id, {
    idempotencyKey: k(),
    amount: '2000.00',
    method: 'CASH',
    paidOn: '2026-10-15',
  })
  await registerPayment(owner, a.id, {
    idempotencyKey: k(),
    amount: '500.00',
    method: 'CASH',
    paidOn: '2026-11-05',
  })

  // B: evento de diciembre con un anticipo cobrado en noviembre (liquidez).
  const b = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-12-10' })
  await contract(b.id, 300_000n)
  await registerPayment(owner, b.id, {
    idempotencyKey: k(),
    amount: '1000.00',
    method: 'CASH',
    paidOn: '2026-11-12',
  })

  // C: evento de noviembre cancelado con el anticipo retenido.
  const c = await seedEvent(venue.id, { status: 'CONFIRMED', eventDate: '2026-11-25' })
  await contract(c.id, 200_000n)
  await registerPayment(owner, c.id, {
    idempotencyKey: k(),
    amount: '600.00',
    method: 'CASH',
    paidOn: '2026-11-01',
  })
  await prisma.event.update({ where: { id: c.id }, data: { status: 'CANCELLED' } })

  // D: apartado de noviembre sin dinero.
  await seedEvent(venue.id, { status: 'HOLD', eventDate: '2026-11-08' })

  // Gasto del evento A pagado en octubre: cuenta en noviembre (el mes del evento).
  await registerExpense(owner, {
    idempotencyKey: k(),
    amount: '300',
    category: 'EVENT_SUPPLIERS',
    method: 'CASH',
    concept: 'Proveedor del evento',
    eventId: a.id,
    spentOn: '2026-10-20',
  })
  // Gasto general de noviembre y otro de octubre (este no cuenta).
  await registerExpense(owner, {
    idempotencyKey: k(),
    amount: '100',
    category: 'UTILITIES',
    method: 'CASH',
    concept: 'Luz de noviembre',
    spentOn: '2026-11-10',
  })
  await registerExpense(owner, {
    idempotencyKey: k(),
    amount: '50',
    category: 'UTILITIES',
    method: 'CASH',
    concept: 'Luz de octubre',
    spentOn: '2026-10-28',
  })
  // Comisión generada por A.
  await prisma.commissionEntry.create({
    data: {
      eventId: a.id,
      beneficiaryUserId: 'u-seller',
      rateBps: 1000,
      kind: 'ACCRUAL',
      amount: 20_000n,
      baseAmount: 250_000n,
      sourceType: 'PAYMENT',
      sourceId: k(),
    },
  })
  return { venue, a, b, c }
}

describe('lensQueries.month (resultado del mes por fecha de evento)', { concurrent: false }, () => {
  beforeEach(async () => {
    active.name = 'max'
    await resetScheduling()
  })

  it('noviembre: cobrado de sus eventos, gastos del mes, comisión y resultado', async () => {
    await seedScenario()
    const { lens } = await lensQueries.month(owner, nov)
    // A: 2000 (octubre) + 500; C: 600 retenido. B es de diciembre.
    expect(lens.collected).toBe(310_000n)
    expect(lens.costs).toEqual({
      eventExpenses: 30_000n,
      looseExpenses: 10_000n,
      commission: 20_000n,
    })
    expect(lens.result).toBe(250_000n)
    // El anticipo de B cobrado en noviembre es liquidez y no suma.
    expect(lens.otherMonths).toBe(100_000n)
  })

  it('D-36: la comisión de un cancelado no cuenta en el resultado', async () => {
    const { c } = await seedScenario()
    await prisma.commissionEntry.create({
      data: {
        eventId: c.id,
        beneficiaryUserId: 'u-seller',
        rateBps: 1000,
        kind: 'ACCRUAL',
        amount: 6_000n,
        baseAmount: 60_000n,
        sourceType: 'PAYMENT',
        sourceId: k(),
      },
    })
    const { lens } = await lensQueries.month(owner, nov)
    expect(lens.costs?.commission).toBe(20_000n)
    const operating = await reportsQueries.operatingResults(owner, nov)
    expect(operating.find((row) => row.eventId === c.id)?.commission).toBe(0n)
  })

  it('diciembre: el anticipo de B pasa a ser lo cobrado de sus eventos', async () => {
    await seedScenario()
    const dec = { from: decStart, to: janStart }
    const { lens } = await lensQueries.month(owner, dec)
    expect(lens.collected).toBe(100_000n)
    expect(lens.otherMonths).toBe(0n)
  })

  it('la lista clasifica cada fila, trae la fecha del evento y va de lo más nuevo a lo más viejo', async () => {
    const { a } = await seedScenario()
    const { rows } = await lensQueries.month(owner, nov)
    const byBucket = (bucket: string) => rows.filter((r) => r.bucket === bucket)
    expect(byBucket('EVENT')).toHaveLength(4) // 2 abonos de A, 1 de C y el gasto del evento A
    expect(byBucket('LOOSE')).toHaveLength(1)
    expect(byBucket('OTHER')).toHaveLength(1)
    const paymentA = rows.find(
      (r) => r.source === 'PAYMENT' && r.eventId === a.id && r.signedAmount === 50_000n,
    )
    expect(paymentA?.eventDate).toBe('2026-11-20')
    const times = rows.map((r) => r.effectiveAt.getTime())
    expect(times).toEqual([...times].sort((x, y) => y - x))
    // Los pagos de comisión nunca entran a esta lista.
    expect(rows.some((r) => r.source === 'COMMISSION_PAYMENT')).toBe(false)
  })

  it('el resultado coincide con el resultado operativo menos los gastos sin evento', async () => {
    await seedScenario()
    const { lens } = await lensQueries.month(owner, nov)
    const operating = await reportsQueries.operatingResults(owner, nov)
    const sum = operating.reduce((total, row) => total + row.result, 0n)
    expect(lens.result).toBe(sum - (lens.costs?.looseExpenses ?? 0n))
  })

  it('Plus: solo el cobrado; sin gastos ni filas de gasto', async () => {
    await seedScenario()
    active.name = 'plus'
    const { lens, rows } = await lensQueries.month(owner, nov)
    expect(lens.collected).toBe(310_000n)
    expect(lens.costs).toBeNull()
    expect(lens.result).toBeNull()
    expect(rows.some((r) => r.source === 'EXPENSE' || r.source === 'EXPENSE_VOID')).toBe(false)
  })

  it('el Administrador solo ve sus salones y no ve gastos generales; el Vendedor no entra', async () => {
    const { venue } = await seedScenario()
    const other = await seedVenue({ name: 'Salón Norte' })

    const own = await lensQueries.month(adminOf(venue.id), nov)
    expect(own.lens.collected).toBe(310_000n)
    expect(own.lens.costs?.looseExpenses).toBe(0n)

    const none = await lensQueries.month(adminOf(other.id), nov)
    expect(none.lens.collected).toBe(0n)
    expect(none.rows).toEqual([])

    const selected = await lensQueries.month(owner, { ...nov, venueId: other.id })
    expect(selected.lens.collected).toBe(0n)

    await expect(lensQueries.month(sellerOf(venue.id), nov)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('Starter no tiene Cobros', async () => {
    active.name = 'starter'
    await expect(lensQueries.month(owner, nov)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
