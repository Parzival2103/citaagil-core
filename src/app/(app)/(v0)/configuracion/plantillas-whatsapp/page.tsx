import { Suspense } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import { TEMPLATE_KEYS, type TemplateKey } from '@/modules/notifications/domain/templates'
import { notificationsQueries } from '@/modules/notifications/queries'
import { TemplateList } from './template-form'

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
  const order = new Map(TEMPLATE_KEYS.map((key, index) => [key, index]))
  const sorted = [...rows].sort(
    (a, b) => (order.get(a.key as TemplateKey) ?? 0) - (order.get(b.key as TemplateKey) ?? 0),
  )
  return (
    <>
      <PageHeader title="Plantillas de WhatsApp" description="Mensajes automáticos de citas" />
      <TemplateList
        rows={sorted.map((t) => ({
          key: t.key as TemplateKey,
          body: t.body,
          recipients: t.recipients,
          enabled: t.enabled,
        }))}
      />
    </>
  )
}
