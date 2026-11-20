import { tzOffset } from '@date-fns/tz'
import { ValidationError } from './errors'

export type LocalDate = string
export type LocalTime = string

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^(\d{2}):(\d{2})$/
const MINUTE = 60_000

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** `YYYY-MM-DD` que existe en el calendario civil (rechaza 2030-02-31 o 2030-13-01). */
export function isValidLocalDate(d: string): boolean {
  const m = DATE_RE.exec(d)
  if (!m) return false
  const y = Number(m[1]),
    mo = Number(m[2]),
    day = Number(m[3])
  const t = new Date(Date.UTC(y, mo - 1, day))
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === day
}

function parseDate(d: LocalDate): [number, number, number] {
  if (!isValidLocalDate(d)) throw new ValidationError('Fecha inválida (YYYY-MM-DD)', 'date')
  const m = DATE_RE.exec(d)!
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}
function parseTime(t: LocalTime): [number, number] {
  const m = TIME_RE.exec(t)
  if (!m) throw new ValidationError('Hora inválida (HH:mm)', 'time')
  const h = Number(m[1]),
    mi = Number(m[2])
  if (h > 23 || mi > 59) throw new ValidationError('Hora inválida', 'time')
  return [h, mi]
}
const pad = (n: number) => String(n).padStart(2, '0')

export function instantToLocal(d: Date, timeZone: string): { date: LocalDate; time: LocalTime } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  }
}

/** Hora inexistente → primer instante válido posterior; ambigua → primera ocurrencia. */
export function localToInstant(date: LocalDate, time: LocalTime, timeZone: string): Date {
  if (!isValidTimeZone(timeZone)) throw new ValidationError('Zona horaria inválida', 'timeZone')
  const [y, mo, d] = parseDate(date)
  const [h, mi] = parseTime(time)
  const wallUtc = Date.UTC(y, mo - 1, d, h, mi)
  const off1 = tzOffset(timeZone, new Date(wallUtc))
  const off2 = tzOffset(timeZone, new Date(wallUtc - off1 * MINUTE))
  const candidates = [...new Set([off1, off2])].map((off) => new Date(wallUtc - off * MINUTE))
  const valid = candidates.filter((c) => {
    const l = instantToLocal(c, timeZone)
    return l.date === date && l.time === time
  })
  if (valid.length > 0) return new Date(Math.min(...valid.map((v) => v.getTime())))
  // Hueco de DST: buscar el primer minuto posterior cuyo offset ya sea el nuevo.
  let lo = Math.min(...candidates.map((c) => c.getTime()))
  let hi = Math.max(...candidates.map((c) => c.getTime()))
  const offAfter = tzOffset(timeZone, new Date(hi))
  while (hi - lo > MINUTE) {
    const mid = lo + Math.floor((hi - lo) / 2 / MINUTE) * MINUTE
    if (tzOffset(timeZone, new Date(mid)) === offAfter) hi = mid
    else lo = mid
  }
  return new Date(hi)
}

export function addLocalDays(date: LocalDate, n: number): LocalDate {
  const [y, m, d] = parseDate(date)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

export function startOfLocalDay(date: LocalDate, timeZone: string): Date {
  return localToInstant(date, '00:00', timeZone)
}

export type PeriodInput = {
  mode: 'FULL_DAY' | 'TIME_RANGE'
  eventDate: LocalDate
  startLocal?: LocalTime
  endLocal?: LocalTime
  endsNextDay?: boolean
  timeZone: string
  bufferBeforeMin: number // solo cuenta en TIME_RANGE
  bufferAfterMin: number // solo cuenta en TIME_RANGE
}

const MIN_DURATION_MIN = 15
const MAX_DURATION_MIN = 7 * 24 * 60

/**
 * Periodo `[start, end)` que ocupa un evento en el salón (I-02b: única función que lo deriva).
 * `FULL_DAY` es el día local exacto (23, 24 o 25 h) y no suma montaje ni limpieza: el día
 * completo ya los absorbe y así dos eventos en días seguidos no chocan (CAL-RN-09, CA-14).
 * `TIME_RANGE` suma `bufferBeforeMin` antes y `bufferAfterMin` después del horario pedido.
 */
export function computePeriod(input: PeriodInput): { start: Date; end: Date } {
  if (input.mode === 'FULL_DAY') {
    return {
      start: startOfLocalDay(input.eventDate, input.timeZone),
      end: startOfLocalDay(addLocalDays(input.eventDate, 1), input.timeZone),
    }
  }
  if (!input.startLocal || !input.endLocal)
    throw new ValidationError('Horario requerido', 'startLocal')
  let start = localToInstant(input.eventDate, input.startLocal, input.timeZone)
  const endDate = input.endsNextDay ? addLocalDays(input.eventDate, 1) : input.eventDate
  let end = localToInstant(endDate, input.endLocal, input.timeZone)
  // El horario pedido debe ser válido por sí mismo: los buffers no pueden "arreglar" un fin
  // anterior al inicio (C-2).
  if ((end.getTime() - start.getTime()) / MINUTE < MIN_DURATION_MIN)
    throw new ValidationError('El fin debe ser posterior al inicio (mínimo 15 min)', 'endLocal')
  start = new Date(start.getTime() - input.bufferBeforeMin * MINUTE)
  end = new Date(end.getTime() + input.bufferAfterMin * MINUTE)
  const minutes = (end.getTime() - start.getTime()) / MINUTE
  if (minutes < MIN_DURATION_MIN)
    throw new ValidationError('El fin debe ser posterior al inicio (mínimo 15 min)', 'endLocal')
  if (minutes > MAX_DURATION_MIN)
    throw new ValidationError('La ocupación no puede exceder 7 días', 'endLocal')
  return { start, end }
}
