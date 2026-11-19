import { Badge } from '@/components/ui/badge'
import { formatLongDate, formatTime12h } from '@/lib/calendar-format'
import { instantToLocal } from '@/lib/time'
import { MESSAGE_STATUS_LABEL } from '@/modules/notifications/domain/templates'
import {
  renderSystemNotification,
  SYSTEM_NOTIFICATION_LABEL,
} from '@/modules/system-notifications/domain/render'
import type { SystemNotificationRow } from '@/modules/system-notifications/queries'

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

/** Etiqueta en texto además del color (D-25): `SENT` éxito, falla en peligro, incierto en aviso. */
const STATUS_TONE: Record<string, Tone> = {
  SENT: 'success',
  FAILED: 'danger',
  FAILED_PROVIDER: 'danger',
  UNCERTAIN: 'warning',
  ACCEPTED: 'info',
  PENDING: 'neutral',
  SENDING: 'neutral',
}

/** El texto tal como salió; si el aviso aún no sale, el que saldrá. Nunca rompe la pantalla. */
function bodyOf(row: SystemNotificationRow): string | null {
  if (row.renderedBody) return row.renderedBody
  try {
    return renderSystemNotification(row.payload)
  } catch {
    return null
  }
}

/** Spec §9: tipo, hora local, estado, texto y, si falló, la causa. Solo lectura. */
export function GroupNoticeLine({
  row,
  timeZone,
}: {
  row: SystemNotificationRow
  timeZone: string
}) {
  const at = instantToLocal(row.createdAt, timeZone)
  const body = bodyOf(row)
  const bodyLabel =
    row.status === 'PENDING' || row.status === 'SENDING'
      ? 'Texto por enviar'
      : row.status === 'FAILED' || row.status === 'FAILED_PROVIDER'
        ? 'Texto del aviso'
        : 'Texto enviado'
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <p className="font-semibold [overflow-wrap:anywhere]">
            {SYSTEM_NOTIFICATION_LABEL[row.kind] ?? row.kind}
          </p>
          <p className="text-sm text-muted-foreground">
            {formatLongDate(at.date)} a las {formatTime12h(at.time)}
          </p>
        </div>
        <Badge tone={STATUS_TONE[row.status] ?? 'neutral'} filled>
          {MESSAGE_STATUS_LABEL[row.status] ?? row.status}
        </Badge>
      </div>
      {body ? (
        <div className="grid gap-1">
          <p className="text-xs font-semibold text-muted-foreground">{bodyLabel}</p>
          <p className="rounded-md bg-muted px-3 py-2 text-sm whitespace-pre-line [overflow-wrap:anywhere]">
            {body}
          </p>
        </div>
      ) : null}
      {row.lastErrorDetail && row.status !== 'SENT' ? (
        <p className="text-sm text-danger [overflow-wrap:anywhere]">
          {`No se pudo enviar: ${row.lastErrorDetail}`}
        </p>
      ) : null}
    </div>
  )
}
