import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { TEMPLATE_KEYS, type TemplateKey } from '@/modules/notifications/domain/templates'
import { notificationsQueries } from '@/modules/notifications/queries'
import { TemplateList } from './template-form'

export const metadata = { title: 'Plantillas de WhatsApp' }

export default async function WhatsAppTemplatesPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'template.manage')
  if (!areaOn(currentPlan().name, 'whatsapp')) notFound()
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Templates ctx={ctx} />
    </Suspense>
  )
}

async function Templates({ ctx }: { ctx: Ctx }) {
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
