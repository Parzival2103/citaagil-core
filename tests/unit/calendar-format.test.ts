import { describe, expect, it } from 'vitest'
import {
  dayOf,
  formatLongDate,
  formatMonthTitle,
  formatShortDate,
  monthNameOf,
  weekdayOf,
} from '@/lib/calendar-format'

describe('calendar-format', () => {
  it('18 de octubre de 2026 es domingo', () => {
    expect(weekdayOf('2026-10-18')).toBe('domingo')
  })
  it('nombre de mes y día', () => {
    expect(monthNameOf('2026-10-18')).toBe('octubre')
    expect(dayOf('2026-10-18')).toBe(18)
  })
  it('formato largo', () => {
    expect(formatLongDate('2026-10-18')).toBe('domingo 18 de octubre de 2026')
  })
  it('formato corto', () => {
    expect(formatShortDate('2026-10-18')).toBe('18 oct')
  })
  it('título de mes', () => {
    expect(formatMonthTitle('2026-10-01')).toBe('Octubre 2026')
  })
  it('rechaza una fecha mal formada', () => {
    expect(() => weekdayOf('18-10-2026')).toThrow()
  })
})
