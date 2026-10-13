import { EVENTS, EXPENSES_OCTOBER, NOW, PAYMENTS, type ProtoEvent } from './fixtures'

export type ProtoVenue = 'todos' | 'lago' | 'roble'

function inVenue(eventVenue: ProtoEvent['venue'], venue: ProtoVenue): boolean {
  return venue === 'todos' || eventVenue === venue
}

function eventById(id: string): ProtoEvent | undefined {
  return EVENTS.find((event) => event.id === id)
}

function cobrado(eventId: string): bigint {
  let total = 0n
  for (const payment of PAYMENTS) {
    if (payment.eventId === eventId) total += payment.amount
  }
  return total
}

export function octoberKpis(venue: ProtoVenue): {
  events: number
  collected: bigint
  pending: bigint
  expenses: bigint
  net: bigint
  commissions: number
  expiredHolds: number
  depositsToReturn: number
} {
  const october = EVENTS.filter(
    (event) =>
      event.date.startsWith('2026-10') && event.status !== 'bloqueo' && inVenue(event.venue, venue),
  )

  let collected = 0n
  for (const payment of PAYMENTS) {
    if (!payment.date.startsWith('2026-10')) continue
    const event = eventById(payment.eventId)
    if (!event || !inVenue(event.venue, venue)) continue
    collected += payment.amount
  }

  let pending = 0n
  for (const event of october) {
    const due = event.contracted - cobrado(event.id)
    if (due > 0n) pending += due
  }

  const expenses = venue === 'roble' ? 0n : EXPENSES_OCTOBER
  const scoped = EVENTS.filter((event) => inVenue(event.venue, venue))
  const commissions = scoped.filter((event) => event.id === 'e1').length
  const expiredHolds = scoped.filter(
    (event) =>
      event.status === 'apartado' &&
      event.hold !== null &&
      event.hold <= NOW &&
      cobrado(event.id) > 0n,
  ).length

  return {
    events: october.length,
    collected,
    pending,
    expenses,
    net: collected - expenses,
    commissions,
    expiredHolds,
    depositsToReturn: 0,
  }
}
