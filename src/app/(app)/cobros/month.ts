import { monthNameOf } from '@/lib/calendar-format'
import { addLocalDays, instantToLocal, startOfLocalDay, type LocalDate } from '@/lib/time'

const MES_RE = /^(\d{4})-(\d{2})$/

function parseMes(mes: string): boolean {
  const m = MES_RE.exec(mes)
  if (!m) return false
  const month = Number(m[2])
  return month >= 1 && month <= 12
}

function mesOfDate(date: LocalDate): string {
  return date.slice(0, 7)
}

function monthStart(mes: string): LocalDate {
  return `${mes}-01`
}

function prevMes(mes: string): string {
  return mesOfDate(addLocalDays(monthStart(mes), -1))
}

function nextMes(mes: string): string {
  return mesOfDate(addLocalDays(monthStart(mes), 32))
}

export function monthRange(
  mes: string | undefined,
  timeZone: string,
  now: Date,
): { from: Date; to: Date; label: string; current: string; prev: string; next: string } {
  const fallback = mesOfDate(instantToLocal(now, timeZone).date)
  const resolved = mes && parseMes(mes) ? mes : fallback
  const start = monthStart(resolved)
  const nextStart = `${nextMes(resolved)}-01` as LocalDate
  const year = Number(resolved.slice(0, 4))
  return {
    from: startOfLocalDay(start, timeZone),
    to: startOfLocalDay(nextStart, timeZone),
    label: `${monthNameOf(start)} ${year}`,
    /** El mes resuelto, `YYYY-MM`. */
    current: resolved,
    prev: prevMes(resolved),
    next: nextMes(resolved),
  }
}
