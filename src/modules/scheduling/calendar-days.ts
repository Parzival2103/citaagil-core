import type { EventStatus } from '@/generated/prisma/enums'
import type { LocalDate } from '@/lib/time'
import {
  calendarKindOf,
  daySummary,
  EVENT_STATUS_PAINT,
  includeOnCalendar,
  type CalendarKind,
} from './status-paint'

export type DayMark =
  | { id: string; kind: CalendarKind }
  | { id: string; kind: null; status: EventStatus }

/**
 * Qué se pinta en cada día (C-6). Un evento sin ocupación (pendiente) cuenta en su `eventDate`; uno
 * con ocupación, en cada fecha que toca su `period` —cruce de medianoche y buffers incluidos—,
 * igual que un bloqueo. Cada id aparece una sola vez por día.
 */
/** Texto accesible del día: tipos de calendario más filas de compañero sin `CalendarKind`. */
export function dayMarksSummary(marks: readonly DayMark[]): string {
  const kinds: CalendarKind[] = []
  const byLabel = new Map<string, number>()
  for (const m of marks) {
    if (m.kind !== null) kinds.push(m.kind)
    else {
      const label = EVENT_STATUS_PAINT[m.status].label
      byLabel.set(label, (byLabel.get(label) ?? 0) + 1)
    }
  }
  const parts: string[] = []
  if (kinds.length > 0) {
    const summary = daySummary(kinds)
    if (summary !== 'libre') parts.push(summary)
  }
  for (const [label, n] of byLabel) {
    parts.push(n === 1 ? `1 ${label.toLowerCase()}` : `${n} ${label.toLowerCase()}s`)
  }
  return parts.length === 0 ? 'libre' : parts.join(', ')
}

export function buildDayMarks(input: {
  events: {
    eventId: string
    eventDate: LocalDate
    status: EventStatus
    visibility?: 'full' | 'row'
  }[]
  occupancies: {
    eventId: string
    status: EventStatus
    dates: LocalDate[]
    visibility?: 'full' | 'row'
  }[]
  blocks: { id: string; dates: LocalDate[] }[]
  /** Citas ya filtradas (sin canceladas), con su fecha local. */
  appointments?: { id: string; date: LocalDate }[]
}): Map<LocalDate, DayMark[]> {
  const byDate = new Map<LocalDate, DayMark[]>()
  const seen = new Set<string>()
  const add = (date: LocalDate, mark: DayMark) => {
    const key = `${mark.id}\0${date}`
    if (seen.has(key)) return
    seen.add(key)
    const list = byDate.get(date) ?? []
    list.push(mark)
    byDate.set(date, list)
  }
  for (const e of input.events) {
    const visibility = e.visibility ?? 'full'
    if (!includeOnCalendar({ visibility, status: e.status })) continue
    const kind = calendarKindOf(e.status)
    if (kind) add(e.eventDate, { id: e.eventId, kind })
    else add(e.eventDate, { id: e.eventId, kind: null, status: e.status })
  }
  for (const o of input.occupancies) {
    const visibility = o.visibility ?? 'full'
    if (!includeOnCalendar({ visibility, status: o.status })) continue
    const kind = calendarKindOf(o.status)
    if (kind) for (const date of o.dates) add(date, { id: o.eventId, kind })
    else for (const date of o.dates) add(date, { id: o.eventId, kind: null, status: o.status })
  }
  for (const a of input.appointments ?? []) add(a.date, { id: a.id, kind: 'pendiente' })
  for (const b of input.blocks) for (const date of b.dates) add(date, { id: b.id, kind: 'bloqueo' })
  return byDate
}
