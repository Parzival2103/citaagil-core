import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Suspense } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { listStackClass } from '@/components/ui/surface'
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
      <ul aria-label="Secciones de configuración" className={`${listStackClass} sm:grid-cols-2`}>
        {cards.map((c) => (
          <li key={c.href}>
            <Link
              href={c.href}
              className="flex min-h-16 items-center gap-3 rounded-card bg-card px-inset py-3 shadow-sm ring-1 ring-foreground/10"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold [overflow-wrap:anywhere]">{c.label}</span>
                <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">
                  {c.hint}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
