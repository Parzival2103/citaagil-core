import { cn } from 'cn'
import { dayOf, monthAbbrOf, weekdayAbbrOf } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'

/** Bloque de fecha de las listas: mes, día y día de la semana. Decorativo; la fecha completa va aparte. */
export function DateMark({ date, className }: { date: LocalDate; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 content-center justify-items-center gap-1 rounded-tile bg-muted leading-none',
        className,
      )}
    >
      <span className="text-[0.625rem] font-semibold tracking-wide text-muted-foreground">
        {monthAbbrOf(date)}
      </span>
      <span className="text-xl font-semibold tabular-nums">{dayOf(date)}</span>
      <span className="text-[0.625rem] font-semibold tracking-wide text-muted-foreground">
        {weekdayAbbrOf(date)}
      </span>
    </span>
  )
}
