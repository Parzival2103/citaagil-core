import Link from 'next/link'
import { Page, PageGrid } from '@/components/layout/page'
import { Button, buttonVariants } from '@/components/ui/button'
import { DataList } from '@/components/ui/data-list'
import { EmptyState } from '@/components/ui/empty-state'
import { controlClass } from '@/components/ui/field'
import { PageHeader } from '@/components/ui/page-header'
import { Section } from '@/components/ui/section'
import { requireCtx } from '@/lib/authz/server'
import { customersQueries } from '@/modules/customers/queries'
import { cn } from 'cn'
import { CustomerForm } from './customer-form'
import { CUSTOMER_COLUMNS, customerItems } from './customers-table'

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
  const count = customers.length
  const description = term
    ? `${count} ${count === 1 ? 'resultado' : 'resultados'} para “${term}”`
    : `${count} ${count === 1 ? 'cliente' : 'clientes'}`

  return (
    <Page>
      <PageHeader
        title="Clientes"
        description={description}
        actions={
          <a href="#nuevo-cliente" className={buttonVariants({ variant: 'outline' })}>
            Nuevo cliente
          </a>
        }
      />
      <PageGrid
        aside={
          <Section id="nuevo-cliente" title="Nuevo cliente">
            <CustomerForm />
          </Section>
        }
      >
        <form
          action="/clientes"
          method="get"
          role="search"
          aria-label="Buscar clientes"
          className="mb-4 grid gap-1.5"
        >
          <label htmlFor="q" className="text-sm font-medium">
            Buscar por nombre o teléfono
          </label>
          <div className="flex gap-2">
            <input
              id="q"
              name="q"
              type="search"
              defaultValue={term}
              className={cn(controlClass, 'flex-1')}
            />
            <Button type="submit" variant="outline">
              Buscar
            </Button>
            {term ? (
              <Link href="/clientes" className={buttonVariants({ variant: 'ghost' })}>
                Limpiar
              </Link>
            ) : null}
          </div>
        </form>
        <DataList
          label="Clientes"
          columns={CUSTOMER_COLUMNS}
          items={customerItems(customers)}
          empty={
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
                  <a href="#nuevo-cliente" className={cn(buttonVariants(), 'w-fit')}>
                    Nuevo cliente
                  </a>
                }
              />
            )
          }
        />
      </PageGrid>
    </Page>
  )
}
