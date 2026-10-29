import Link from 'next/link'
import { Plus, Search } from 'lucide-react'
import { Page } from '@/components/layout/page'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { controlClass } from '@/components/ui/field'
import { requireCtx } from '@/lib/authz/server'
import { customersQueries } from '@/modules/customers/queries'
import { cn } from 'cn'
import { CustomerForm } from './customer-form'
import { CustomerList } from './customers-table'
import { NewCustomerPanel } from './new-customer-panel'

function clientesHref(term: string, nuevo = false): string {
  const params = new URLSearchParams()
  if (term) params.set('q', term)
  if (nuevo) params.set('nuevo', '1')
  const query = params.toString()
  return query ? `/clientes?${query}` : '/clientes'
}

export const instant = false

export const metadata = { title: 'Clientes' }

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const term = typeof query.q === 'string' ? query.q : ''
  const ctx = await requireCtx()
  const customers = await customersQueries.search(ctx, term)
  const nuevo = query.nuevo === '1'
  const closeHref = clientesHref(term)
  const openHref = clientesHref(term, true)
  const count = customers.length
  const description = term
    ? `${count} ${count === 1 ? 'resultado' : 'resultados'} para “${term}”`
    : `${count} ${count === 1 ? 'cliente' : 'clientes'}`

  return (
    <Page>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
          <p className="mt-1 text-muted-foreground">{description}</p>
        </div>
        <div role="group" aria-label="Acciones">
          <Link href={openHref} className={cn(buttonVariants(), 'shrink-0')}>
            <Plus aria-hidden="true" />
            Nuevo cliente
          </Link>
        </div>
      </div>
      <div
        className={
          nuevo ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6' : undefined
        }
      >
        <div className="min-w-0">
          <form
            action="/clientes"
            method="get"
            role="search"
            aria-label="Buscar clientes"
            className="mb-4 grid gap-1.5"
          >
            <label htmlFor="q" className="sr-only">
              Buscar por nombre o teléfono
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                id="q"
                name="q"
                type="search"
                placeholder="Buscar por nombre o teléfono"
                defaultValue={term}
                className={cn(controlClass, 'pl-9')}
              />
            </div>
            {term ? (
              <Link href="/clientes" className={cn(buttonVariants({ variant: 'ghost' }), 'w-fit')}>
                Limpiar búsqueda
              </Link>
            ) : null}
          </form>
          {customers.length === 0 ? (
            term ? (
              <div className="grid gap-2 py-4">
                <p className="text-muted-foreground">Sin clientes que coincidan.</p>
                <Link
                  href="/clientes"
                  className={cn(buttonVariants({ variant: 'outline' }), 'w-fit')}
                >
                  Limpiar búsqueda
                </Link>
              </div>
            ) : (
              <EmptyState
                title="Aún no hay clientes"
                action={
                  <Link href={openHref} className={cn(buttonVariants(), 'w-fit')}>
                    <Plus aria-hidden="true" />
                    Nuevo cliente
                  </Link>
                }
              />
            )
          ) : (
            <CustomerList customers={customers} />
          )}
        </div>
        {nuevo ? (
          <NewCustomerPanel closeHref={closeHref}>
            <CustomerForm />
          </NewCustomerPanel>
        ) : null}
      </div>
    </Page>
  )
}
