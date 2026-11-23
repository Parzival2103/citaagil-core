import { Suspense, type ReactNode } from 'react'
import { Package, Sparkles } from 'lucide-react'
import { notFound } from 'next/navigation'
import { SettingsEmpty } from '../settings-empty'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { Section } from '@/components/ui/section'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { formatMoney } from '@/lib/money'
import { catalogQueries } from '@/modules/catalog/queries'
import { CatalogItemActions, NewCatalogItem } from './catalog-forms'
import { PublicToggle } from './public-toggle'

export const metadata = { title: 'Catálogo' }

export default async function CatalogPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'catalog.manage')
  if (!areaOn(currentPlan().name, 'catalog')) notFound()
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CatalogSettings ctx={ctx} />
    </Suspense>
  )
}

function CatalogList({
  items,
  empty,
}: {
  items: { id: string; name: string; price: string; actions: ReactNode }[]
  empty: string
}) {
  if (items.length === 0) {
    const packages = empty.startsWith('Aún no hay paquetes')
    return (
      <SettingsEmpty
        icon={
          packages ? (
            <Package className="relative size-12" strokeWidth={1.5} />
          ) : (
            <Sparkles className="relative size-12" strokeWidth={1.5} />
          )
        }
        title={empty}
        description={
          packages
            ? 'Los paquetes que crees aparecerán aquí con su precio.'
            : 'Los servicios que crees aparecerán aquí con su precio.'
        }
      />
    )
  }
  return (
    <ul className="grid gap-3">
      {items.map((item) => (
        <li
          key={item.id}
          className="grid gap-3 rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10"
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{item.name}</span>
            <span className="shrink-0 font-semibold tabular-nums">{item.price}</span>
          </div>
          {item.actions}
        </li>
      ))}
    </ul>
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
        titleAction={
          <div className="flex flex-row flex-nowrap items-center justify-end gap-2">
            <NewCatalogItem kind="package" />
            <NewCatalogItem kind="service" variant="outline" />
          </div>
        }
      />
      <div className="grid gap-section">
        <Section id="paquetes" title="Paquetes">
          <CatalogList
            empty="Aún no hay paquetes. Crea el primero."
            items={packages.map((p) => ({
              id: p.id,
              name: p.name,
              price: formatMoney(p.price),
              actions: (
                <>
                  <PublicToggle kind="package" id={p.id} name={p.name} isPublic={p.isPublic} />
                  <CatalogItemActions kind="package" id={p.id} name={p.name} price={p.price} />
                </>
              ),
            }))}
          />
        </Section>
        <Section id="servicios" title="Servicios">
          <CatalogList
            empty="Aún no hay servicios. Crea el primero."
            items={services.map((s) => ({
              id: s.id,
              name: s.name,
              price: formatMoney(s.price),
              actions: (
                <>
                  <PublicToggle kind="service" id={s.id} name={s.name} isPublic={s.isPublic} />
                  <CatalogItemActions kind="service" id={s.id} name={s.name} price={s.price} />
                </>
              ),
            }))}
          />
        </Section>
      </div>
    </>
  )
}
