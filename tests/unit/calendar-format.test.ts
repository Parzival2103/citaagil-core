import { describe, expect, it } from 'vitest'
import {
  dayOf,
  daysInMonth,
  formatDayMonthDate,
  formatLongDate,
  formatMonthTitle,
  formatShortDate,
  formatTime12h,
  mondayOffset,
  monthAbbrOf,
  monthNameOf,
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
  it('fecha sin año: día de la semana, día y mes', () => {
    expect(formatDayMonthDate('2026-11-19')).toBe('jueves 19 de noviembre')
    expect(formatDayMonthDate('2026-10-18')).toBe('domingo 18 de octubre')
  })
  it('hora en 12 h con am/pm en minúscula', () => {
    expect(formatTime12h('11:15')).toBe('11:15 am')
    expect(formatTime12h('17:30')).toBe('5:30 pm')
    expect(formatTime12h('12:00')).toBe('12:00 pm')
    expect(formatTime12h('00:00')).toBe('12:00 am')
    expect(formatTime12h('00:05')).toBe('12:05 am')
    expect(formatTime12h('09:05')).toBe('9:05 am')
    expect(formatTime12h('12:59')).toBe('12:59 pm')
    expect(formatTime12h('13:00')).toBe('1:00 pm')
    expect(formatTime12h('23:59')).toBe('11:59 pm')
  })
  it('hora inválida se rechaza', () => {
    expect(() => formatTime12h('24:00')).toThrow()
    expect(() => formatTime12h('9:5')).toThrow()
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
  it('las abreviaturas rechazan una fecha mal formada', () => {
    expect(() => monthAbbrOf('18-10-2026')).toThrow()
    expect(() => weekdayAbbrOf('2026-10')).toThrow()
  })
})
