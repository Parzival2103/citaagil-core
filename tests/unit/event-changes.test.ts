import { describe, expect, it } from 'vitest'
import { compact, dateChange, textChange, totalChange } from '@/usecases/event-changes'

describe('event-changes (D-5)', () => {
  it('dateChange es null si la fecha no cambia y devuelve antes y después si cambia', () => {
    expect(dateChange('2026-12-12', '2026-12-12')).toBeNull()
    expect(dateChange('2026-12-12', '2026-12-19')).toEqual({
      field: 'date',
      before: '2026-12-12',
      after: '2026-12-19',
    })
  })

  it('textChange es null si el texto no cambia y conserva null en un lado', () => {
    expect(textChange('venue', 'A', 'A')).toBeNull()
    expect(textChange('time', null, null)).toBeNull()
    expect(textChange('venue', 'A', 'B')).toEqual({ field: 'venue', before: 'A', after: 'B' })
    expect(textChange('line', null, 'Se agregó: DJ')).toEqual({
      field: 'line',
      before: null,
      after: 'Se agregó: DJ',
    })
  })

  it('totalChange devuelve centavos como cadena y es null si no cambia', () => {
    expect(totalChange(10n, 10n)).toBeNull()
    expect(totalChange(10n, 20n)).toEqual({ field: 'total', before: '10', after: '20' })
  })

  it('compact descarta los null', () => {
    const x = { field: 'cancelled' } as const
    expect(compact([null, x, null])).toEqual([x])
    expect(compact([null])).toEqual([])
  })
})

describe('timeLabel', () => {
  it('formatea el rango en 12 horas y es null sin horario', async () => {
    const { timeLabel } = await import('@/usecases/event-changes')
    expect(timeLabel('11:15', '15:00')).toBe('11:15 am – 3:00 pm')
    expect(timeLabel(null, null)).toBeNull()
    expect(timeLabel('09:00', null)).toBe('9:00 am – —')
  })
})
