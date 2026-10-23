import Link from 'next/link'
import { Suspense } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'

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
  const cards = [
    { href: '/configuracion/empresa', label: 'Empresa', hint: 'Datos del negocio y documentos' },
    {
      href: '/configuracion/apariencia',
      label: 'Apariencia',
      hint: 'Color, logo, esquema y módulos',
    },
    {
      href: '/configuracion/salones',
      label: 'Salones',
      hint: 'Salones, capacidad y cómo se rentan',
    },
    {
      href: '/configuracion/equipo',
      label: 'Equipo',
      hint: 'Usuarios, roles y teléfonos de aviso',
    },
    ...(modules.notifications
      ? [
          {
            href: '/configuracion/plantillas-whatsapp',
            label: 'Plantillas de WhatsApp',
            hint: 'Texto y destinatarios de cada aviso',
          },
        ]
      : []),
  ]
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
