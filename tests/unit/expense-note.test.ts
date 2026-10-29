import { describe, expect, it } from 'vitest'
import { expenseNoteLine } from '@/app/(app)/cobros/expense-note'

describe('nota del gasto', () => {
  it('no pinta una línea si la nota está vacía', () => {
    expect(expenseNoteLine(null)).toBeNull()
    expect(expenseNoteLine('   ')).toBeNull()
  })

  it('devuelve el texto recortado', () => {
    expect(expenseNoteLine('  Flores del pasillo  ')).toBe('Flores del pasillo')
  })
})
