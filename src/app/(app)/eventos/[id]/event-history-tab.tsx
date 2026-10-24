import type { HistoryRow } from './event-types'
import { listStackClass, raisedStackClass } from '@/components/ui/surface'

const ACTION_LABEL: Record<string, string> = {
  'event.createDraft': 'Creado como borrador',
  'event.addLine': 'Línea agregada',
  'event.removeLine': 'Línea quitada',
  'event.updateNonMonetary': 'Datos actualizados',
  'event.changeSeller': 'Vendedor cambiado',
  'event.cancel': 'Evento cancelado',
  'event.hold': 'Fecha apartada',
  'event.expire': 'Apartado vencido',
  'event.confirmWithoutDeposit': 'Confirmado sin anticipo',
  'event.extendHold': 'Apartado extendido',
  'event.reschedule': 'Reprogramado',
  'event.complete': 'Marcado como realizado',
  'event.confirm': 'Confirmado por anticipo',
  'payment.register': 'Abono registrado',
  'payment.reverse': 'Abono anulado',
  'refund.register': 'Devolución registrada',
  'refund.void': 'Devolución anulada',
}

export function EventHistoryTab({ rows }: { rows: HistoryRow[] }) {
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">
        Orden de los hechos registrados para este evento.
      </p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Sin hechos registrados.</p>
      ) : (
        <ul className={listStackClass}>
          {rows.map((row) => (
            <li key={row.id} className={raisedStackClass}>
              <p className="text-sm text-muted-foreground">{row.atLabel}</p>
              <p className="[overflow-wrap:anywhere]">
                {ACTION_LABEL[row.action] ?? row.action} · {row.actorName}
              </p>
              {row.reason ? <p className="[overflow-wrap:anywhere]">Motivo: {row.reason}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
