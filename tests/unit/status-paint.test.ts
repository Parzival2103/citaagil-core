import { describe, expect, it } from 'vitest'
import { EventStatus } from '@/generated/prisma/enums'
import {
  CALENDAR_ORDER,
  CALENDAR_PAINT,
  calendarKindOf,
  daySummary,
  EVENT_STATUS_PAINT,
} from '@/modules/scheduling/status-paint'

describe('pintura de estados (V2)', () => {
  it('tres tipos de calendario en orden fijo: apartado rojo, pendiente amarillo, bloqueo negro', () => {
    expect(CALENDAR_ORDER).toEqual(['apartado', 'pendiente', 'bloqueo'])
    expect(CALENDAR_ORDER.map((k) => CALENDAR_PAINT[k].dot)).toEqual([
      'bg-mark-danger',
      'bg-mark-warning',
      'bg-foreground',
    ])
    expect(CALENDAR_ORDER.map((k) => CALENDAR_PAINT[k].label)).toEqual([
      'Apartado',
      'Pendiente',
      'Bloqueo',
    ])
  })

  it('estado del evento → tipo de calendario; vencido y cancelado no se pintan', () => {
    expect(calendarKindOf('DRAFT')).toBe('pendiente')
    expect(calendarKindOf('QUOTED')).toBe('pendiente')
    expect(calendarKindOf('HOLD')).toBe('pendiente')
    expect(calendarKindOf('CONFIRMED')).toBe('apartado')
    expect(calendarKindOf('COMPLETED')).toBe('apartado')
    expect(calendarKindOf('EXPIRED')).toBeNull()
    expect(calendarKindOf('CANCELLED')).toBeNull()
  })

  it('resumen textual del día acompaña al color', () => {
    expect(daySummary([])).toBe('libre')
    expect(daySummary(['pendiente'])).toBe('1 pendiente')
    expect(daySummary(['bloqueo', 'pendiente', 'apartado', 'apartado'])).toBe(
      '2 apartados, 1 pendiente, 1 bloqueo',
    )
    expect(daySummary(['pendiente', 'apartado', 'pendiente'])).toBe('1 apartado, 2 pendientes')
  })

  it('cada estado del evento tiene etiqueta en español y clases nombradas', () => {
    for (const status of Object.values(EventStatus)) {
      const paint = EVENT_STATUS_PAINT[status]
      expect(paint.label.length).toBeGreaterThan(0)
      expect(paint.border).toMatch(/^border-/)
      expect(paint.text).toMatch(/^text-/)
    }
    expect(EVENT_STATUS_PAINT.HOLD.label).toBe('Apartado')
    expect(EVENT_STATUS_PAINT.EXPIRED.label).toBe('Vencido')
    expect(EVENT_STATUS_PAINT.COMPLETED.label).toBe('Realizado')
  })
})
