import { CalendarDays } from 'lucide-react'
import { Card } from '@/components/ui/card'
import {
  dayOf,
  formatLongDate,
  monthAbbrOf,
  shortYearOf,
  weekdayAbbrOf,
  weekdayOf,
} from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'

/**
 * Tarjeta de la fecha de hoy en Inicio. El bloque visual (abreviaturas, día grande, icono) es
 * decorativo; el texto completo vive en un `<time>` solo para lectores. Ver REP-RN-01 y D-25.
 */
export function HomeDate({ today }: { today: LocalDate }) {
  return (
    <Card className="w-full max-w-sm flex-row items-center gap-3 px-4">
      <time dateTime={today} className="sr-only">
        Hoy es {formatLongDate(today)}
      </time>
      <div aria-hidden="true" className="flex w-full min-w-0 items-center gap-3">
        <div className="grid shrink-0 justify-items-center gap-0.5">
          <span className="text-[0.6875rem] font-semibold tracking-[0.08em] text-muted-foreground">
            {monthAbbrOf(today)}
          </span>
          <span className="text-3xl font-semibold leading-none tabular-nums">{dayOf(today)}</span>
          <span className="text-[0.6875rem] font-semibold tracking-[0.08em] text-muted-foreground">
            {weekdayAbbrOf(today)}
          </span>
        </div>
        <span className="h-10 w-px shrink-0 bg-border" />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Hoy es</p>
          <p className="flex flex-wrap items-baseline gap-1">
            <span className="text-lg font-semibold leading-tight [overflow-wrap:anywhere]">
              {weekdayOf(today)}
            </span>
            <span className="text-sm text-muted-foreground">{shortYearOf(today)}</span>
          </p>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary-on-page">
          <CalendarDays className="size-5" aria-hidden="true" />
        </span>
      </div>
    </Card>
  )
}
