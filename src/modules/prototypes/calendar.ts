import { EVENTS, type ProtoEvent, type ProtoStatus } from './fixtures'

export function eventsOn(
  date: string,
  venue: 'todos' | 'lago' | 'roble',
  status: 'todos' | ProtoStatus,
): ProtoEvent[] {
  return EVENTS.filter((event) => event.date === date)
    .filter((event) => venue === 'todos' || event.venue === venue)
    .filter((event) => status === 'todos' || event.status === status)
    .sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
}

export function dayIntent(events: ProtoEvent[]): 'reserva' | 'detalle' {
  return events.length === 0 ? 'reserva' : 'detalle'
}
