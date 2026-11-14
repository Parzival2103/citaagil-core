import type { EventStatus } from '@/generated/prisma/enums'
import type { LocalDate } from '@/lib/time'
import { calendarKindOf, type CalendarKind } from './status-paint'

export type DayMark = { id: string; kind: CalendarKind }

/**
 * Qué se pinta en cada día (C-6). Un evento sin ocupación (pendiente) cuenta en su `eventDate`; uno
 * con ocupación, en cada fecha que toca su `period` —cruce de medianoche y buffers incluidos—,
 * igual que un bloqueo. Cada id aparece una sola vez por día.
 */
export function buildDayMarks(input: {
  events: { eventId: string; eventDate: LocalDate; status: EventStatus }[]
  occupancies: { eventId: string; status: EventStatus; dates: LocalDate[] }[]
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
    const kind = calendarKindOf(e.status)
    if (kind) add(e.eventDate, { id: e.eventId, kind })
  }
  for (const o of input.occupancies) {
    const kind = calendarKindOf(o.status)
    if (kind) for (const date of o.dates) add(date, { id: o.eventId, kind })
  }
  for (const a of input.appointments ?? []) add(a.date, { id: a.id, kind: 'pendiente' })
  for (const b of input.blocks) for (const date of b.dates) add(date, { id: b.id, kind: 'bloqueo' })
  return byDate
}
