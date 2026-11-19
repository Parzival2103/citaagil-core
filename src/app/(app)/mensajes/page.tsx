import { notFound } from 'next/navigation'
import Link from 'next/link'
import { MessageCircle } from 'lucide-react'
import { Page } from '@/components/layout/page'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { PageHeader } from '@/components/ui/page-header'
import { cn } from 'cn'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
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
import { getWhatsAppProvider } from '@/modules/notifications/providers'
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

/** Orden pedido de la barra. Enviados queda al final: la pantalla sigue teniendo esa pestaña (MSG-RN-21). */
const TAB_ORDER: MessageTab[] = [
  'pendientes',
  'aceptados',
  'fallidos',
  'cancelados',
  'inciertos',
  'enviados',
]

export default async function MensajesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const q = await searchParams
  const ctx = await requireCtx()
  if (!areaOn(currentPlan().name, 'whatsapp') || !can(ctx, 'message.manage')) notFound()
  const tab = (MESSAGE_TABS as readonly string[]).includes(String(q.estado))
    ? (q.estado as MessageTab)
    : 'pendientes'
  const [rows, counts] = await Promise.all([
    notificationsQueries.list(ctx, tab),
    notificationsQueries.tabCounts(ctx),
  ])
  const now = new Date()
  const providerIdempotent = getWhatsAppProvider().idempotent

  return (
    <Page>
      <PageHeader
        title="Mensajes"
        description="Avisos de WhatsApp: pendientes, enviados y fallidos"
        actions={
          <Link
            href="/mensajes/avisos-del-grupo"
            className={buttonVariants({ variant: 'outline' })}
          >
            Avisos del grupo
          </Link>
        }
      />
      <nav
        aria-label="Estado de los avisos"
        className="sticky top-0 z-10 -mx-4 mb-4 flex min-w-0 gap-1 overflow-x-auto border-b border-border bg-background px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
      >
        {TAB_ORDER.map((t) => (
          <Link
            key={t}
            href={`/mensajes?estado=${t}`}
            aria-current={t === tab ? 'true' : undefined}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-[0.8125rem] whitespace-nowrap sm:text-sm',
              t === tab
                ? 'border-primary-on-page font-semibold text-primary-on-page'
                : 'border-transparent text-muted-foreground',
            )}
          >
            {TAB_LABEL[t]} ({counts[t]})
          </Link>
        ))}
      </nav>
      <MessageFeedbackProvider>
        {rows.length === 0 ? (
          <IllustratedEmpty
            icon={<MessageCircle className="relative size-12" strokeWidth={1.5} />}
            title="Sin avisos en esta pestaña."
            description="Cuando un aviso quede en este estado, aparecerá aquí."
          />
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
                    {...messageActionState(m, now, providerIdempotent)}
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
