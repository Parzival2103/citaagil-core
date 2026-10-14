import Link from 'next/link'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { customersQueries } from '@/modules/customers/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { CustomerForm } from './customer-form'

export const instant = false

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const term = typeof query.q === 'string' ? query.q : ''
  const ctx = await requireCtx()
  const [company, venueList, customers] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    customersQueries.search(ctx, term),
  ])

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[
        { id: 'todos', name: 'Todos' },
        ...venueList.map((v) => ({ id: v.id, name: v.name })),
      ]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="clientes"
      venueSelectAction="/clientes"
    >
      <h1 className="mb-4 text-xl font-semibold">Clientes</h1>
      <form action="/clientes" method="get" className="mb-4 flex gap-2">
        <input
          name="q"
          defaultValue={term}
          aria-label="Buscar por nombre o teléfono"
          placeholder="Buscar por nombre o teléfono"
          className="min-h-11 flex-1 border border-border bg-card px-2.5 text-base"
        />
        <button type="submit" className="min-h-11 border border-border bg-card px-3">
          Buscar
        </button>
      </form>
      {customers.length === 0 ? (
        <p className="mb-4 text-muted-foreground">Sin clientes que coincidan.</p>
      ) : (
        <ul className="mb-6">
          {customers.map((c) => (
            <li key={c.id} className="border-t border-border">
              <Link href={`/clientes/${c.id}`} className="block min-h-11 py-3">
                <span className="block font-semibold">{c.name}</span>
                <span className="block text-sm text-muted-foreground">{c.phone}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <CustomerForm />
    </AppShell>
  )
}
