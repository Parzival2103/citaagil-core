import { formatLongDate } from '@/lib/calendar-format'
import { instantToLocal } from '@/lib/time'
import {
  CANCEL_REASON_LABEL,
  MESSAGE_STATUS_LABEL,
  TEMPLATE_LABEL,
  type TemplateKey,
} from '@/modules/notifications/domain/templates'
import type { MessageRow } from '@/modules/notifications/queries'

/** §7.2 Mensajes: aviso, destinatario, cita, estado en texto, motivo o error, intentos y marca stale. */
export function MessageLine({ message: m }: { message: MessageRow }) {
  const at = instantToLocal(m.appointment.startsAt, m.appointment.timeZone)
  const who =
    m.recipientRole === 'STAFF'
      ? `Vendedor: ${m.appointment.seller.name}`
      : `Cliente: ${m.appointment.customer.name}`
  return (
    <div className="grid gap-0.5">
      <p className="font-semibold [overflow-wrap:anywhere]">
        {TEMPLATE_LABEL[m.templateKey as TemplateKey]} ·{' '}
        {MESSAGE_STATUS_LABEL[m.status] ?? m.status}
      </p>
      <p className="text-sm [overflow-wrap:anywhere]">
        {who}
        {m.recipientPhone ? ` (${m.recipientPhone})` : ''}
      </p>
      <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
        Cita de {m.appointment.customer.name} el {formatLongDate(at.date)} a las {at.time}
      </p>
      {m.cancelReason ? (
        <p className="text-sm [overflow-wrap:anywhere]">
          Motivo: {CANCEL_REASON_LABEL[m.cancelReason] ?? m.cancelReason}
        </p>
      ) : null}
      {m.lastErrorDetail && m.status !== 'SENT' ? (
        <p className="text-sm">Último error: {m.lastErrorDetail}</p>
      ) : null}
      {m.attempts > 0 ? (
        <p className="text-sm text-muted-foreground">Intentos: {m.attempts}</p>
      ) : null}
      {m.staleAt ? <p className="text-sm font-semibold">La cita cambió después del envío</p> : null}
      {m.staleAt && m.renderedBody ? (
        <p className="text-sm whitespace-pre-line [overflow-wrap:anywhere]">
          Texto enviado: «{m.renderedBody}»
        </p>
      ) : null}
      {m.reconcileNote ? <p className="text-sm">Nota de conciliación: {m.reconcileNote}</p> : null}
    </div>
  )
}
