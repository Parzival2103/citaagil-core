import Link from 'next/link'
import { Suspense } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import { CONFIG_ITEMS } from './config-items'

const TEMPLATES_HREF = '/configuracion/plantillas-whatsapp'

export const metadata = { title: 'Configuración' }

export default async function ConfiguracionHubPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'settings.manage')
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Hub ctx={ctx} />
    </Suspense>
  )
}

async function Hub({ ctx }: { ctx: Ctx }) {
  const modules = await appearanceQueries.getModules(ctx)
  const cards = CONFIG_ITEMS.filter((item) =>
    item.href === TEMPLATES_HREF ? modules.notifications : true,
  )
  return (
    <>
      <PageHeader title="Configuración" description="Ajustes de tu instalación" />
      <ul aria-label="Secciones de configuración" className="grid gap-3 sm:grid-cols-2">
        {cards.map((c) => (
          <li key={c.href}>
            <Link
              href={c.href}
              className="block min-h-11 rounded-lg bg-card p-4 ring-1 ring-foreground/10 hover:bg-muted"
            >
              <span className="block font-semibold">{c.label}</span>
              <span className="block text-sm text-muted-foreground">{c.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
