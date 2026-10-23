import { notFound } from 'next/navigation'
import { Page } from '@/components/layout/page'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import {
  MESSAGE_STATUS_LABEL,
  TEMPLATE_LABEL,
  type TemplateKey,
} from '@/modules/notifications/domain/templates'
import {
  MESSAGE_TABS,
  notificationsQueries,
  type MessageTab,
} from '@/modules/notifications/queries'
import { messageActionState } from '@/modules/notifications/domain/actions'
import { MessageActions } from './message-actions'
import { MessageFeedbackProvider } from './message-feedback'
import { MessageLine } from './message-line'

export const instant = false

export const metadata = { title: 'Mensajes' }

const TAB_LABEL: Record<MessageTab, string> = {
  pendientes: 'Pendientes',
  aceptados: 'Aceptados',
  enviados: 'Enviados',
  fallidos: 'Fallidos',
  inciertos: 'Inciertos',
  cancelados: 'Cancelados',
}

export default async function MensajesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const q = await searchParams
  const ctx = await requireCtx()
  const modules = await appearanceQueries.getModules(ctx)
  // D-24 y §4.3: sin módulo o sin permiso, la pantalla no existe.
  if (!modules.notifications || !can(ctx, 'message.manage')) notFound()
  const tab = (MESSAGE_TABS as readonly string[]).includes(String(q.estado))
    ? (q.estado as MessageTab)
    : 'pendientes'
  const rows = await notificationsQueries.list(ctx, tab)
  const now = new Date()

  return (
    <Page>
      <PageHeader
        title="Mensajes"
        description="Avisos de WhatsApp: pendientes, enviados y fallidos"
      />
      <div className="mb-4">
        <SegmentedControl
          label="Estado de los avisos"
          items={MESSAGE_TABS.map((t) => ({
            href: `/mensajes?estado=${t}`,
            label: TAB_LABEL[t],
            active: t === tab,
          }))}
        />
      </div>
      <MessageFeedbackProvider>
        {rows.length === 0 ? (
          <EmptyState title="Sin avisos en esta pestaña." />
        ) : (
          <ul className="grid gap-3">
            {rows.map((m) => (
              <li key={m.id}>
                <Card className="px-4">
                  <MessageLine message={m} />
                  <p>
                    <Badge>{MESSAGE_STATUS_LABEL[m.status] ?? m.status}</Badge>
                  </p>
                  <MessageActions
                    messageId={m.id}
                    status={m.status}
                    {...messageActionState(m, now)}
                    summary={`el aviso «${TEMPLATE_LABEL[m.templateKey as TemplateKey]}» para el ${
                      m.recipientRole === 'STAFF' ? 'Vendedor' : 'Cliente'
                    } de la cita de ${m.appointment.customer.name}`}
                  />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </MessageFeedbackProvider>
    </Page>
  )
}
