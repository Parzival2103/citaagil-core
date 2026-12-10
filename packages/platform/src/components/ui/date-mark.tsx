import { cn } from 'cn'
import { dayOf, monthAbbrOf, weekdayAbbrOf } from '../../calendar-format'
import type { LocalDate } from '../../time'

/** Bloque de fecha de las listas: mes, día y día de la semana. Decorativo; la fecha completa va aparte. */
export function DateMark({ date, className }: { date: LocalDate; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 content-center justify-items-center gap-1 rounded-tile bg-primary/15 leading-none',
        className,
      )}
    >
      <span className="text-[0.625rem] font-semibold tracking-wide text-primary-on-page">
        {monthAbbrOf(date)}
      </span>
      <span className="text-xl font-semibold tabular-nums">{dayOf(date)}</span>
      <span className="text-[0.625rem] font-semibold tracking-wide text-primary-on-page">
        {weekdayAbbrOf(date)}
      </span>
    </span>
  )
}
