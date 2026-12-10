import type { ReactNode } from 'react'
import {
  Ban,
  Banknote,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CircleCheck,
  FilePlus2,
  History,
  MessageSquareText,
  Minus,
  Pencil,
  Plus,
  TimerOff,
  Undo2,
  UserRound,
  UserRoundCog,
  X,
  type LucideIcon,
} from 'lucide-react'
import { cn } from 'cn'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { listStackClass } from '@/components/ui/surface'
import { IconTile, TabSection, detailCardClass } from './detail-section'
import type { HistoryRow } from './event-types'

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
  'event.comment': 'Comentario agregado',
  'event.confirm': 'Confirmado por anticipo',
  'payment.register': 'Abono registrado',
  'payment.reverse': 'Abono anulado',
  'refund.register': 'Devolución registrada',
  'refund.void': 'Devolución anulada',
  'guarantee.register': 'Garantía de daños recibida',
  'guarantee.accept': 'Garantía de daños aceptada',
  'guarantee.reject': 'Garantía de daños rechazada',
  'guarantee.void': 'Garantía de daños anulada',
  'guarantee.settle': 'Garantía de daños devuelta o retenida',
  'guarantee.settlement.void': 'Resolución de garantía anulada',
}

/** Icono de cada hecho; lo que anula, cancela o vence va en tono warning. */
const ACTION_ICON: Record<string, { icon: LucideIcon; warn?: true }> = {
  'event.createDraft': { icon: FilePlus2 },
  'event.addLine': { icon: Plus },
  'event.removeLine': { icon: Minus, warn: true },
  'event.updateNonMonetary': { icon: Pencil },
  'event.changeSeller': { icon: UserRoundCog },
  'event.cancel': { icon: Ban, warn: true },
  'event.hold': { icon: CalendarCheck },
  'event.expire': { icon: TimerOff, warn: true },
  'event.confirmWithoutDeposit': { icon: CircleCheck },
  'event.extendHold': { icon: CalendarPlus },
  'event.reschedule': { icon: CalendarClock },
  'event.complete': { icon: CircleCheck },
  'event.comment': { icon: MessageSquareText },
  'event.confirm': { icon: CircleCheck },
  'payment.register': { icon: Banknote },
  'payment.reverse': { icon: Ban, warn: true },
  'refund.register': { icon: Undo2 },
  'refund.void': { icon: X, warn: true },
  'guarantee.register': { icon: Banknote },
  'guarantee.accept': { icon: CircleCheck },
  'guarantee.reject': { icon: Ban, warn: true },
  'guarantee.void': { icon: Ban, warn: true },
  'guarantee.settle': { icon: Undo2 },
  'guarantee.settlement.void': { icon: X, warn: true },
}

function HistoryLine({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-muted-foreground">
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="[overflow-wrap:anywhere]">{children}</span>
    </li>
  )
}

export function EventHistoryTab({ rows }: { rows: HistoryRow[] }) {
  return (
    <TabSection id="historial-hechos" icon={History} title="Historial del evento">
      {rows.length === 0 ? (
        <IllustratedEmpty
          compact
          icon={<History className="relative size-7" />}
          title="Sin hechos registrados"
          description="Aquí aparece cada cambio del evento, con quién lo hizo."
        />
      ) : (
        <ul className={listStackClass}>
          {rows.map((row) => {
            const meta = ACTION_ICON[row.action]
            return (
              <li key={row.id} className={cn(detailCardClass, 'flex gap-3 p-inset')}>
                <IconTile icon={meta?.icon ?? History} tone={meta?.warn ? 'warning' : 'primary'} />
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <p className="font-semibold [overflow-wrap:anywhere]">
                    {ACTION_LABEL[row.action] ?? row.action}
                  </p>
                  <ul className="grid gap-1">
                    <HistoryLine icon={UserRound}>{row.actorName}</HistoryLine>
                    <HistoryLine icon={CalendarDays}>{row.atLabel}</HistoryLine>
                    {row.reason ? (
                      <HistoryLine icon={MessageSquareText}>Motivo: {row.reason}</HistoryLine>
                    ) : null}
                  </ul>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </TabSection>
  )
}
