import { notFound } from 'next/navigation'
import { PrototypeShell, prototypeClock, type PrototypeNav } from '@/components/prototype/shell'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import { settingsQueries } from '@/modules/settings/queries'
import type { ProtoVenue } from '@/modules/prototypes/kpis'

export const instant = false

const LATER = 'Esta propuesta cubre Inicio, Calendario y el detalle del evento.'

const TITLES = {
  Clientes: 'clientes',
  Cobros: 'cobros',
  Más: 'mas',
} as const

type Title = keyof typeof TITLES

const VENUES = [
  { id: 'todos', name: 'Todos' },
  { id: 'lago', name: 'Jardín del Lago' },
  { id: 'roble', name: 'Salón Roble' },
]

const MAS_ITEMS = ['Citas', 'Reportes', 'Mensajes', 'Configuración', 'Perfil']

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function isTitle(value: string | undefined): value is Title {
  return value === 'Clientes' || value === 'Cobros' || value === 'Más'
}

export default async function PrototipoDespuesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const titulo = first(query.titulo)
  if (!isTitle(titulo)) notFound()
  const salones = first(query.salones)
  const salon = first(query.salon)
  const venueCount = salones === '1' ? 1 : 2
  const venue: ProtoVenue =
    salones === '1' ? 'lago' : salon === 'lago' || salon === 'roble' ? salon : 'todos'
  const ctx = await requireCtx()
  const company = await settingsQueries.getCompany()
  const modules = titulo === 'Más' ? await appearanceQueries.getModules(ctx) : null
  const items = MAS_ITEMS.filter((item) => item !== 'Mensajes' || modules?.notifications === true)
  const userName = ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'
  const current: PrototypeNav = TITLES[titulo]
  return (
    <PrototypeShell
      venueCount={venueCount}
      venues={VENUES}
      venue={venue}
      companyName={company.name}
      userName={userName}
      clock={prototypeClock(company.timeZone)}
      current={current}
      action="/prototipo/despues"
      preserve={{ titulo }}
    >
      <section className="grid max-w-xl gap-3">
        <h1 className="text-xl font-semibold">{titulo}</h1>
        <p>{LATER}</p>
        {titulo === 'Más' ? (
          <ul className="mt-2">
            {items.map((item) => (
              <li key={item} className="border-t border-border py-3">
                <p className="font-semibold">{item}</p>
                <p className="mt-1 text-sm text-muted-foreground">{LATER}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </PrototypeShell>
  )
}
