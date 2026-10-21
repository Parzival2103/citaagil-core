import { Suspense } from 'react'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import type { TemplateKey } from '@/modules/notifications/domain/templates'
import { notificationsQueries } from '@/modules/notifications/queries'
import { TemplateForm } from './template-form'

export default async function WhatsAppTemplatesPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'template.manage')
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <Templates ctx={ctx} />
    </Suspense>
  )
}

async function Templates({ ctx }: { ctx: Ctx }) {
  const modules = await appearanceQueries.getModules(ctx)
  if (!modules.notifications) {
    return (
      <section className="grid max-w-xl gap-2">
        <h1 className="text-xl font-semibold">Plantillas de WhatsApp</h1>
        <p className="text-muted-foreground">
          Los mensajes están apagados. Enciéndelos en Apariencia → Módulos.
        </p>
      </section>
    )
  }
  const rows = await notificationsQueries.templates(ctx)
  return (
    <section className="grid max-w-xl gap-2">
      <h1 className="text-xl font-semibold">Plantillas de WhatsApp</h1>
      <p className="text-sm text-muted-foreground">
        Cada aviso se envía con el texto vigente al momento del envío. Las variables se llenan con
        los datos de la cita.
      </p>
      {rows.map((t) => (
        <TemplateForm
          key={`${t.key}|${t.body}|${t.recipients}|${t.enabled}`}
          templateKey={t.key as TemplateKey}
          body={t.body}
          recipients={t.recipients}
          enabled={t.enabled}
        />
      ))}
    </section>
  )
}
