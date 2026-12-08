import { describe, expect, it } from 'vitest'
import { includeOnCalendar } from '@/modules/scheduling/status-paint'

describe('includeOnCalendar (D-9)', () => {
  it('el detalle completo sigue sin pintar vencido ni cancelado', () => {
    expect(includeOnCalendar({ visibility: 'full', status: 'CANCELLED' })).toBe(false)
    expect(includeOnCalendar({ visibility: 'full', status: 'EXPIRED' })).toBe(false)
    expect(includeOnCalendar({ visibility: 'full', status: 'HOLD' })).toBe(true)
  })

  it('la fila pinta también vencido y cancelado', () => {
    expect(includeOnCalendar({ visibility: 'row', status: 'CANCELLED' })).toBe(true)
    expect(includeOnCalendar({ visibility: 'row', status: 'EXPIRED' })).toBe(true)
    expect(includeOnCalendar({ visibility: 'row', status: 'DRAFT' })).toBe(true)
  })
})
