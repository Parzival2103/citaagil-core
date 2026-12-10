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

/** `jueves 19 de noviembre`: como la fecha larga, sin el año (avisos de WhatsApp). */
export function formatDayMonthDate(date: LocalDate): string {
  return `${weekdayOf(date)} ${dayOf(date)} de ${monthNameOf(date)}`
}

/** `HH:mm` → `11:15 am`, `5:30 pm`. Medianoche es `12:xx am` y mediodía `12:xx pm`. */
export function formatTime12h(time: string): string {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  if (!m) throw new ValidationError('Hora inválida (HH:mm)', 'time')
  const hour = Number(m[1])
  return `${hour % 12 === 0 ? 12 : hour % 12}:${m[2]} ${hour < 12 ? 'am' : 'pm'}`
}

/** `HH:mm` → `4 pm`, `4:30 pm`, `12 am`: como `formatTime12h`, sin los minutos cuando son «:00». */
export function formatTime12hShort(time: string): string {
  return formatTime12h(time).replace(':00 ', ' ')
}

/**
 * Horario de un evento por horario: `sábado 28 de noviembre de 4 pm a 11 pm`, o
 * `… de 8 pm a 2 am del siguiente día` si cruza la medianoche (también con fin a las 12 am).
 * `date` es el día de inicio; solo formatea, no calcula con fechas.
 */
export function formatEventSchedule(
  date: LocalDate,
  start: string,
  end: string,
  endsNextDay: boolean,
): string {
  const range = `${formatDayMonthDate(date)} de ${formatTime12hShort(start)} a ${formatTime12hShort(end)}`
  return endsNextDay ? `${range} del siguiente día` : range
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
