import { describe, expect, it } from 'vitest'
import {
  filterMovementsByMethod,
  filterMovementsByType,
} from '@/app/(app)/cobros/movements-filter'

const rows = [
  { source: 'PAYMENT' as const, method: 'CASH' as const },
  { source: 'EXPENSE' as const, method: 'TRANSFER' as const },
  { source: 'REFUND' as const, method: 'OTHER' as const },
  { source: 'COMMISSION_PAYMENT' as const, method: 'CASH' as const },
]

describe('filtro de movimientos', () => {
  it('filtra por método y se combina con el de tipo', () => {
    expect(filterMovementsByMethod(rows, 'all')).toHaveLength(4)
    expect(filterMovementsByMethod(rows, 'CASH').map((row) => row.source)).toEqual([
      'PAYMENT',
      'COMMISSION_PAYMENT',
    ])
    expect(filterMovementsByMethod(rows, 'TRANSFER')).toEqual([rows[1]])
    expect(filterMovementsByMethod(rows, 'OTHER')).toEqual([rows[2]])
    expect(filterMovementsByMethod(filterMovementsByType(rows, 'payments'), 'CASH')).toEqual([
      rows[0],
    ])
  })
})
