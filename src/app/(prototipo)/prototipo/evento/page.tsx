import { EventView } from '@/components/prototype/event-view'
import { PrototypeShell, prototypeClock } from '@/components/prototype/shell'
import { requireCtx } from '@/lib/authz/server'
import { EVENTS } from '@/modules/prototypes/fixtures'
import type { ProtoVenue } from '@/modules/prototypes/kpis'
import { settingsQueries } from '@/modules/settings/queries'

export const instant = false

const VENUES = [
  { id: 'todos', name: 'Todos' },
  { id: 'lago', name: 'Jardín del Lago' },
  { id: 'roble', name: 'Salón Roble' },
]

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function chosenVenue(
  salones: string | undefined,
  salon: string | undefined,
): { venueCount: number; venue: ProtoVenue } {
  if (salones === '1') return { venueCount: 1, venue: 'lago' }
  const venue: ProtoVenue = salon === 'lago' || salon === 'roble' ? salon : 'todos'
  return { venueCount: 2, venue }
}

function resolveEventId(id: string | undefined): string {
  if (id && EVENTS.some((event) => event.id === id)) return id
  return 'e3'
}

export default async function PrototipoEventoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const estado = first(query.estado)
  const rawId = first(query.id)
  const eventId = resolveEventId(rawId)
  const { venueCount, venue } = chosenVenue(first(query.salones), first(query.salon))
  const ctx = await requireCtx()
  const company = await settingsQueries.getCompany()
  const userName = ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'
  const preserve: Record<string, string> = {}
  if (rawId) preserve.id = rawId
  if (estado) preserve.estado = estado

  return (
    <PrototypeShell
      venueCount={venueCount}
      venues={VENUES}
      venue={venue}
      companyName={company.name}
      userName={userName}
      clock={prototypeClock(company.timeZone)}
      current="calendario"
      action="/prototipo/evento"
      preserve={preserve}
    >
      <EventView eventId={eventId} {...(estado !== undefined ? { estado } : {})} />
    </PrototypeShell>
  )
}
