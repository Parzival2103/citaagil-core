import { ValidationError } from './errors'
import type { LocalDate } from './time'

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const

function parts(date: LocalDate): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!m) throw new ValidationError('Fecha inválida (YYYY-MM-DD)', 'date')
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}

export function weekdayOf(date: LocalDate): string {
  const { year, month, day } = parts(date)
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? ''
}

export function monthNameOf(date: LocalDate): string {
  return MONTHS[parts(date).month - 1] ?? ''
}

export function dayOf(date: LocalDate): number {
  return parts(date).day
}

export function formatLongDate(date: LocalDate): string {
  const { year, day } = parts(date)
  return `${weekdayOf(date)} ${day} de ${monthNameOf(date)} de ${year}`
}

export function formatShortDate(date: LocalDate): string {
  return `${dayOf(date)} ${monthNameOf(date).slice(0, 3)}`
}

/** Abreviatura de mes para la tarjeta de fecha: `OCT`, `SEP`. */
export function monthAbbrOf(date: LocalDate): string {
  return monthNameOf(date).slice(0, 3).toUpperCase()
}

/** Abreviatura del día de la semana: `LUN`, `MIÉ`, `SÁB`. */
export function weekdayAbbrOf(date: LocalDate): string {
  return weekdayOf(date).slice(0, 3).toUpperCase()
}

export function formatMonthTitle(date: LocalDate): string {
  const { year } = parts(date)
  const month = monthNameOf(date)
  return `${(month[0] ?? '').toUpperCase()}${month.slice(1)} ${year}`
}

/** Lunes = 0 … domingo = 6. */
export function mondayOffset(date: LocalDate): number {
  const { year, month, day } = parts(date)
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7
}

/** Días civiles del mes de `monthStart` (el día del argumento no importa). */
export function daysInMonth(monthStart: LocalDate): number {
  const { year, month } = parts(monthStart)
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** 0 = domingo … 6 = sábado, de una fecha local. */
export function weekdayIndex(date: LocalDate): number {
  const { year, month, day } = parts(date)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}
