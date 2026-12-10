import type { Cents } from '@/lib/money'
import type { CashSource } from '@/modules/reports/domain/cash'
import { operatingResult } from '@/modules/reports/domain/sales'

/** Eventos que llevan o pueden llevar dinero (borrador y cotizado no): D-33. */
export const LENS_EVENT_STATUSES = ['HOLD', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] as const

export const COLLECTION_SOURCE_LIST: readonly CashSource[] = [
  'PAYMENT',
  'PAYMENT_REVERSAL',
  'REFUND',
  'REFUND_VOID',
]

export const EXPENSE_SOURCE_LIST: readonly CashSource[] = ['EXPENSE', 'EXPENSE_VOID']

/**
 * EVENT: dinero o gasto de un evento con fecha en el mes (de cualquier fecha efectiva).
 * LOOSE: gasto sin evento con fecha de gasto en el mes.
 * OTHER: cobro hecho en el mes de un evento con fecha fuera del mes (liquidez, no suma).
 */
export type LensBucket = 'EVENT' | 'LOOSE' | 'OTHER'

export type LensTotals = {
  collected: Cents
  eventExpenses: Cents
  looseExpenses: Cents
  otherMonths: Cents
}

export type MonthLens = {
  /** Cobrado de eventos del mes: abonos aceptados menos devoluciones, de cualquier fecha. */
  collected: Cents
  /** Garantías de daños retenidas de eventos del mes (D-38). */
  retained: Cents
  /** `null` cuando el plan no incluye gastos y comisiones (Plus). */
  costs: { eventExpenses: Cents; looseExpenses: Cents; commission: Cents } | null
  /** `null` cuando `costs` es `null`. */
  result: Cents | null
  /** Dinero de otros meses (liquidez): no entra en el resultado. */
  otherMonths: Cents
}

export function lensTotals(
  rows: readonly { source: CashSource; signedAmount: Cents; bucket: LensBucket }[],
): LensTotals {
  let collected = 0n
  let eventExpenses = 0n
  let looseExpenses = 0n
  let otherMonths = 0n
  for (const row of rows) {
    const money = COLLECTION_SOURCE_LIST.includes(row.source)
    const expense = EXPENSE_SOURCE_LIST.includes(row.source)
    if (row.bucket === 'EVENT' && money) collected += row.signedAmount
    else if (row.bucket === 'EVENT' && expense) eventExpenses -= row.signedAmount
    else if (row.bucket === 'LOOSE' && expense) looseExpenses -= row.signedAmount
    else if (row.bucket === 'OTHER' && money) otherMonths += row.signedAmount
  }
  return { collected, eventExpenses, looseExpenses, otherMonths }
}

export function buildMonthLens(input: {
  totals: LensTotals
  commission: Cents
  retained: Cents
  withCosts: boolean
}): MonthLens {
  const { totals, retained } = input
  if (!input.withCosts) {
    return {
      collected: totals.collected,
      retained,
      costs: null,
      result: null,
      otherMonths: totals.otherMonths,
    }
  }
  const costs = {
    eventExpenses: totals.eventExpenses,
    looseExpenses: totals.looseExpenses,
    commission: input.commission,
  }
  return {
    collected: totals.collected,
    retained,
    costs,
    result: operatingResult({
      collected: totals.collected,
      retained,
      expenses: costs.eventExpenses + costs.looseExpenses,
      commission: costs.commission,
    }),
    otherMonths: totals.otherMonths,
  }
}

/** Un evento sin dinero, gastos ni comisión no aparece en el resultado operativo. */
export function hasLensActivity(row: {
  collected: Cents
  retained: Cents
  expenses: Cents
  commission: Cents
}): boolean {
  return row.collected !== 0n || row.retained !== 0n || row.expenses !== 0n || row.commission !== 0n
}
