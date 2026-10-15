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
  it('cinco tipos de calendario en orden fijo, cada uno con punto distinto', () => {
    expect(CALENDAR_ORDER).toEqual(['interes', 'apartado', 'confirmado', 'realizado', 'bloqueo'])
    const dots = CALENDAR_ORDER.map((k) => CALENDAR_PAINT[k].dot)
    expect(new Set(dots).size).toBe(5)
    expect(CALENDAR_ORDER.map((k) => CALENDAR_PAINT[k].label)).toEqual([
      'Interés',
      'Apartado',
      'Confirmado',
      'Realizado',
      'Bloqueo',
    ])
  })

  it('estado del evento → tipo de calendario; vencido y cancelado no se pintan', () => {
    expect(calendarKindOf('DRAFT')).toBe('interes')
    expect(calendarKindOf('QUOTED')).toBe('interes')
    expect(calendarKindOf('HOLD')).toBe('apartado')
    expect(calendarKindOf('CONFIRMED')).toBe('confirmado')
    expect(calendarKindOf('COMPLETED')).toBe('realizado')
    expect(calendarKindOf('EXPIRED')).toBeNull()
    expect(calendarKindOf('CANCELLED')).toBeNull()
  })

  it('resumen textual del día acompaña al color', () => {
    expect(daySummary([])).toBe('libre')
    expect(daySummary(['interes'])).toBe('1 con interés')
    expect(daySummary(['bloqueo', 'apartado', 'apartado'])).toBe('2 apartados, 1 bloqueo')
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
