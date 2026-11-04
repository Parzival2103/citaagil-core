import { PrototypeShell, prototypeClock } from '@/components/prototype/shell'
import { InicioView } from '@/components/prototype/inicio-view'
import { requireCtx } from '@/lib/authz/server'
import { settingsQueries } from '@/modules/settings/queries'
import type { ProtoVenue } from '@/modules/prototypes/kpis'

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
): {
  venueCount: number
  venue: ProtoVenue
} {
  if (salones === '1') return { venueCount: 1, venue: 'lago' }
  const venue: ProtoVenue = salon === 'lago' || salon === 'roble' ? salon : 'todos'
  return { venueCount: 2, venue }
}

export default async function PrototipoInicioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const { venueCount, venue } = chosenVenue(first(query.salones), first(query.salon))
  const estado = first(query.estado)
  const ctx = await requireCtx()
  const company = await settingsQueries.getCompany()
  const userName = ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'
  return (
    <PrototypeShell
      venueCount={venueCount}
      venues={VENUES}
      venue={venue}
      companyName={company.name}
      userName={userName}
      clock={prototypeClock(company.timeZone)}
      current="inicio"
      action="/prototipo/inicio"
      preserve={estado ? { estado } : {}}
    >
      <InicioView venue={venue} {...(estado !== undefined ? { estado } : {})} />
    </PrototypeShell>
  )
}
