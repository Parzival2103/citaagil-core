import { describe, expect, it } from 'vitest'
import {
  dayOf,
  daysInMonth,
  formatLongDate,
  formatMonthTitle,
  formatShortDate,
  mondayOffset,
  monthAbbrOf,
  monthNameOf,
  shortYearOf,
  weekdayAbbrOf,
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
  it('el lunes es 0 y el domingo es 6', () => {
    expect(mondayOffset('2026-10-05')).toBe(0)
    expect(mondayOffset('2026-10-01')).toBe(3)
    expect(mondayOffset('2026-10-04')).toBe(6)
    expect(mondayOffset('2026-10-18')).toBe(6)
  })
  it('días del mes, incluido febrero bisiesto', () => {
    expect(daysInMonth('2026-10-01')).toBe(31)
    expect(daysInMonth('2026-10-18')).toBe(31)
    expect(daysInMonth('2026-04-01')).toBe(30)
    expect(daysInMonth('2026-02-01')).toBe(28)
    expect(daysInMonth('2024-02-01')).toBe(29)
  })
  it('rechaza un desfase o un mes mal formado', () => {
    expect(() => mondayOffset('18-10-2026')).toThrow()
    expect(() => daysInMonth('2026-10')).toThrow()
  })
  it('abrevia los 12 meses en mayúsculas', () => {
    expect(
      Array.from({ length: 12 }, (_, i) =>
        monthAbbrOf(`2026-${String(i + 1).padStart(2, '0')}-01`),
      ),
    ).toEqual(['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'])
  })
  it('abrevia los 7 días de la semana en mayúsculas', () => {
    expect(
      Array.from({ length: 7 }, (_, i) =>
        weekdayAbbrOf(`2026-10-${String(12 + i).padStart(2, '0')}`),
      ),
    ).toEqual(['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'])
  })
  it('año corto con apóstrofo, también en el cambio de siglo', () => {
    expect(shortYearOf('2026-10-23')).toBe("'26")
    expect(shortYearOf('2000-01-01')).toBe("'00")
    expect(shortYearOf('1999-12-31')).toBe("'99")
  })
  it('las abreviaturas rechazan una fecha mal formada', () => {
    expect(() => monthAbbrOf('18-10-2026')).toThrow()
    expect(() => weekdayAbbrOf('2026-10')).toThrow()
    expect(() => shortYearOf('2026-10')).toThrow()
  })
})
