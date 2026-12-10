import { describe, expect, it } from 'vitest'
import type { CashSource } from '@/modules/reports/domain/cash'
import {
  buildMonthLens,
  hasLensActivity,
  lensTotals,
  type LensBucket,
} from '@/modules/reports/domain/lens'

const row = (source: CashSource, signedAmount: bigint, bucket: LensBucket) => ({
  source,
  signedAmount,
  bucket,
})

describe('lensTotals', () => {
  it('suma el cobrado de los eventos del mes: abonos, anulaciones y devoluciones', () => {
    const totals = lensTotals([
      row('PAYMENT', 100_000n, 'EVENT'),
      row('PAYMENT_REVERSAL', -20_000n, 'EVENT'),
      row('REFUND', -10_000n, 'EVENT'),
      row('REFUND_VOID', 5_000n, 'EVENT'),
    ])
    expect(totals.collected).toBe(75_000n)
  })

  it('separa gastos de evento, gastos sin evento y dinero de otros meses', () => {
    const totals = lensTotals([
      row('EXPENSE', -30_000n, 'EVENT'),
      row('EXPENSE_VOID', 5_000n, 'EVENT'),
      row('EXPENSE', -40_000n, 'LOOSE'),
      row('PAYMENT', 90_000n, 'OTHER'),
      row('REFUND', -10_000n, 'OTHER'),
    ])
    expect(totals.eventExpenses).toBe(25_000n)
    expect(totals.looseExpenses).toBe(40_000n)
    expect(totals.otherMonths).toBe(80_000n)
    expect(totals.collected).toBe(0n)
  })

  it('ignora los pagos de comisión: viven solo en la caja', () => {
    const totals = lensTotals([row('COMMISSION_PAYMENT', -20_000n, 'LOOSE')])
    expect(totals).toEqual({
      collected: 0n,
      eventExpenses: 0n,
      looseExpenses: 0n,
      otherMonths: 0n,
    })
  })
})

describe('buildMonthLens', () => {
  const totals = {
    collected: 70_000n,
    eventExpenses: 25_000n,
    looseExpenses: 40_000n,
    otherMonths: 80_000n,
  }

  it('Max: resultado = cobrado − gastos − comisión generada', () => {
    const lens = buildMonthLens({ totals, commission: 2_000n, retained: 0n, withCosts: true })
    expect(lens.result).toBe(3_000n)
    expect(lens.costs).toEqual({
      eventExpenses: 25_000n,
      looseExpenses: 40_000n,
      commission: 2_000n,
    })
    expect(lens.otherMonths).toBe(80_000n)
  })

  it('Plus: solo el cobrado; sin gastos ni resultado', () => {
    const lens = buildMonthLens({ totals, commission: 2_000n, retained: 500n, withCosts: false })
    expect(lens.collected).toBe(70_000n)
    expect(lens.retained).toBe(500n)
    expect(lens.costs).toBeNull()
    expect(lens.result).toBeNull()
  })
})

describe('hasLensActivity', () => {
  it('un evento sin dinero, gastos ni comisión no cuenta', () => {
    expect(hasLensActivity({ collected: 0n, retained: 0n, expenses: 0n, commission: 0n })).toBe(
      false,
    )
    expect(hasLensActivity({ collected: 1n, retained: 0n, expenses: 0n, commission: 0n })).toBe(
      true,
    )
    expect(hasLensActivity({ collected: 0n, retained: 0n, expenses: 1n, commission: 0n })).toBe(
      true,
    )
    expect(hasLensActivity({ collected: 0n, retained: 0n, expenses: 0n, commission: 1n })).toBe(
      true,
    )
    expect(hasLensActivity({ collected: 0n, retained: 1n, expenses: 0n, commission: 0n })).toBe(
      true,
    )
  })
})
