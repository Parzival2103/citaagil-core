import Link from 'next/link'
import { notFound } from 'next/navigation'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { appearanceQueries } from '@/modules/appearance/queries'
import { TEMPLATE_LABEL, type TemplateKey } from '@/modules/notifications/domain/templates'
import {
  MESSAGE_TABS,
  notificationsQueries,
  type MessageTab,
} from '@/modules/notifications/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { messageActionState } from '@/modules/notifications/domain/actions'
import { MessageActions } from './message-actions'
import { MessageLine } from './message-line'

export const instant = false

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
  const [company, venueList, modules] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    appearanceQueries.getModules(ctx),
  ])
  // D-24 y §4.3: sin módulo o sin permiso, la pantalla no existe.
  if (!modules.notifications || !can(ctx, 'message.manage')) notFound()
  const tab = (MESSAGE_TABS as readonly string[]).includes(String(q.estado))
    ? (q.estado as MessageTab)
    : 'pendientes'
  const rows = await notificationsQueries.list(ctx, tab)
  const now = new Date()

  return (
    <AppShell
      venueCount={venueList.length}
      venues={[
        { id: 'todos', name: 'Todos' },
        ...venueList.map((v) => ({ id: v.id, name: v.name })),
      ]}
      venue="todos"
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="mas"
      venueSelectAction="/mensajes"
    >
      <h1 className="mb-4 text-xl font-semibold">Mensajes</h1>
      <nav aria-label="Estado de los avisos" className="mb-4 flex flex-wrap gap-2">
        {MESSAGE_TABS.map((t) => (
          <Link
            key={t}
            href={`/mensajes?estado=${t}`}
            aria-current={t === tab ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center border px-3 ${t === tab ? 'border-primary-on-page font-semibold text-primary-on-page' : 'border-border'}`}
          >
            {TAB_LABEL[t]}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Sin avisos en esta pestaña.</p>
      ) : (
        <ul>
          {rows.map((m) => (
            <li key={m.id} className="border-t border-border py-3">
              <MessageLine message={m} />
              <MessageActions
                messageId={m.id}
                status={m.status}
                {...messageActionState(m, now)}
                summary={`el aviso «${TEMPLATE_LABEL[m.templateKey as TemplateKey]}» de la cita de ${m.appointment.customer.name}`}
              />
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  )
}
