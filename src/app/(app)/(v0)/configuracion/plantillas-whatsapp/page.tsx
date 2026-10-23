import { Suspense } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import type { TemplateKey } from '@/modules/notifications/domain/templates'
import { notificationsQueries } from '@/modules/notifications/queries'
import { TemplateForm } from './template-form'

export const metadata = { title: 'Plantillas de WhatsApp' }

export default async function WhatsAppTemplatesPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'template.manage')
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Templates ctx={ctx} />
    </Suspense>
  )
}

async function Templates({ ctx }: { ctx: Ctx }) {
  const modules = await appearanceQueries.getModules(ctx)
  if (!modules.notifications) {
    return (
      <>
        <PageHeader title="Plantillas de WhatsApp" />
        <p className="text-muted-foreground">
          Los mensajes están apagados. Enciéndelos en Apariencia → Módulos.
        </p>
      </>
    )
  }
  const rows = await notificationsQueries.templates(ctx)
  return (
    <>
      <PageHeader
        title="Plantillas de WhatsApp"
        description="Cada aviso se envía con el texto vigente al momento del envío. Las variables se llenan con los datos de la cita."
      />
      <div className="grid gap-3 lg:grid-cols-2">
        {rows.map((t) => (
          <TemplateForm
            key={t.key}
            templateKey={t.key as TemplateKey}
            body={t.body}
            recipients={t.recipients}
            enabled={t.enabled}
          />
        ))}
      </div>
    </>
  )
}
