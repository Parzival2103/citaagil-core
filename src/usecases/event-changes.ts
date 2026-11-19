import { formatTime12h } from '@/lib/calendar-format'
import type { EventChange } from '@/modules/system-notifications/domain/payload'

/** Diferencias puras para el aviso `event.changed` (D-5): `null` si no hay un cambio real. */

export function dateChange(before: string, after: string): EventChange | null {
  return before === after ? null : { field: 'date', before, after }
}

export function textChange(
  field: 'time' | 'venue' | 'attendees' | 'line',
  before: string | null,
  after: string | null,
): EventChange | null {
  return before === after ? null : { field, before, after }
}

export function totalChange(before: bigint, after: bigint): EventChange | null {
  return before === after
    ? null
    : { field: 'total', before: before.toString(), after: after.toString() }
}

export function compact(changes: (EventChange | null)[]): EventChange[] {
  return changes.filter((c): c is EventChange => c !== null)
}

/** Horario legible («11:15 am – 3:00 pm»); `null` si el evento no tiene horario. */
export function timeLabel(startLocal: string | null, endLocal: string | null): string | null {
  if (!startLocal && !endLocal) return null
  return [startLocal, endLocal].map((t) => (t ? formatTime12h(t) : '—')).join(' – ')
}
