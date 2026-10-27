import { Suspense } from 'react'
import { DataList } from '@/components/ui/data-list'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formatMoney } from '@/lib/money'
import { catalogQueries } from '@/modules/catalog/queries'
import { CatalogItemActions, NewCatalogItem } from './catalog-forms'

export const metadata = { title: 'Catálogo' }

export default async function CatalogPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'catalog.manage')
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CatalogSettings ctx={ctx} />
    </Suspense>
  )
}

async function CatalogSettings({ ctx }: { ctx: Ctx }) {
  const [packages, services] = await Promise.all([
    catalogQueries.listPackages(ctx),
    catalogQueries.listServices(ctx),
  ])
  return (
    <>
      <PageHeader
        title="Catálogo"
        description="Paquetes y servicios"
        actions={
          <div className="flex flex-wrap gap-4">
            <NewCatalogItem kind="package" />
            <NewCatalogItem kind="service" />
          </div>
        }
      />
      <section className="grid gap-6">
        <div>
          <h2 className="mb-3 text-lg font-semibold">Paquetes</h2>
          <DataList
            items={packages.map((p) => ({
              id: p.id,
              title: p.name,
              meta: formatMoney(p.price),
              trailing: (
                <CatalogItemActions kind="package" id={p.id} name={p.name} price={p.price} />
              ),
            }))}
            empty={
              <p className="text-muted-foreground">Aún no hay paquetes. Crea el primero.</p>
            }
          />
        </div>
        <div>
          <h2 className="mb-3 text-lg font-semibold">Servicios</h2>
          <DataList
            items={services.map((s) => ({
              id: s.id,
              title: s.name,
              meta: formatMoney(s.price),
              trailing: (
                <CatalogItemActions kind="service" id={s.id} name={s.name} price={s.price} />
              ),
            }))}
            empty={
              <p className="text-muted-foreground">Aún no hay servicios. Crea el primero.</p>
            }
          />
        </div>
      </section>
    </>
  )
}
