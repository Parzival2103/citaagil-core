import { describe, expect, it } from 'vitest'
import {
  collectedInPeriod,
  movementLabel,
  movementSign,
  monthTotals,
} from '@/modules/reports/domain/cash'

describe('caja', () => {
  it('firma cada origen', () => {
    expect(movementSign('PAYMENT')).toBe(1)
    expect(movementSign('PAYMENT_REVERSAL')).toBe(-1)
    expect(movementSign('REFUND')).toBe(-1)
    expect(movementSign('REFUND_VOID')).toBe(1)
    expect(movementSign('EXPENSE')).toBe(-1)
    expect(movementSign('EXPENSE_VOID')).toBe(1)
    expect(movementSign('COMMISSION_PAYMENT')).toBe(-1)
    expect(movementSign('COMMISSION_PAYMENT_VOID')).toBe(1)
  })

  it('etiqueta en español, con signo que no depende del color', () => {
    expect(movementLabel({ source: 'PAYMENT', category: null, beneficiaryName: null })).toBe(
      'Abono',
    )
    expect(
      movementLabel({ source: 'PAYMENT_REVERSAL', category: null, beneficiaryName: null }),
    ).toBe('Anulación de abono')
    expect(movementLabel({ source: 'REFUND', category: null, beneficiaryName: null })).toBe(
      'Devolución',
    )
    expect(movementLabel({ source: 'REFUND_VOID', category: null, beneficiaryName: null })).toBe(
      'Anulación de devolución',
    )
    expect(
      movementLabel({ source: 'EXPENSE', category: 'MAINTENANCE', beneficiaryName: null }),
    ).toBe('Gasto · Mantenimiento')
    expect(
      movementLabel({ source: 'EXPENSE_VOID', category: 'MAINTENANCE', beneficiaryName: null }),
    ).toBe('Anulación de gasto')
    expect(
      movementLabel({ source: 'COMMISSION_PAYMENT', category: null, beneficiaryName: 'Ana' }),
    ).toBe('Pago de comisión · Ana')
    expect(
      movementLabel({ source: 'COMMISSION_PAYMENT_VOID', category: null, beneficiaryName: 'Ana' }),
    ).toBe('Anulación de pago de comisión')
  })

  it('separa entradas, salidas y cobros del mes', () => {
    const rows = [
      { source: 'PAYMENT' as const, signedAmount: 200_000n, method: 'CASH' as const },
      { source: 'EXPENSE' as const, signedAmount: -50_000n, method: 'CASH' as const },
      { source: 'PAYMENT' as const, signedAmount: 300_000n, method: 'TRANSFER' as const },
    ]
    const totals = monthTotals(rows)
    expect(totals.inflows).toBe(500_000n)
    expect(totals.outflows).toBe(50_000n)
    expect(totals.net).toBe(450_000n)
    expect(totals.byMethod.CASH).toEqual({ inflows: 200_000n, outflows: 50_000n, net: 150_000n })
    expect(collectedInPeriod(rows)).toBe(500_000n)
  })
})

describe('garantía de daños (D-38)', () => {
  it.each([
    ['GUARANTEE', 1, 'Garantía de daños recibida'],
    ['GUARANTEE_VOID', -1, 'Anulación de garantía de daños'],
    ['GUARANTEE_REFUND', -1, 'Devolución de garantía de daños'],
    ['GUARANTEE_REFUND_VOID', 1, 'Anulación de devolución de garantía de daños'],
  ] as const)('%s tiene signo y nombre, y no es cobrado', (source, sign, label) => {
    expect(movementSign(source)).toBe(sign)
    expect(movementLabel({ source, category: null, beneficiaryName: null })).toBe(label)
    expect(collectedInPeriod([{ source, signedAmount: 100n }])).toBe(0n)
  })
})
