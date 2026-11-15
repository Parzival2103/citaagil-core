import Link from 'next/link'
import { CalendarDays } from 'lucide-react'
import { cn } from 'cn'
import { dayOf, formatLongDate, monthAbbrOf, weekdayAbbrOf, weekdayOf } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'

/**
 * Tarjeta de la fecha de hoy en Inicio. El bloque visual (abreviaturas, día grande, icono) es
 * decorativo; el texto completo vive en un `<time>` solo para lectores. Ver REP-RN-01 y D-25.
 */
export function HomeDate({ today, href }: { today: LocalDate; href?: string }) {
  const weekday = weekdayOf(today)
  const weekdayLabel = `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}`
  const className = cn(
    'flex w-full items-center gap-3 rounded-card bg-card px-3 py-2.5 text-card-foreground ring-1 ring-primary/20 shadow-[0_10px_28px_0_color-mix(in_srgb,var(--primary)_38%,transparent)] md:w-fit lg:w-full',
  )
  const body = (
    <>
      <time dateTime={today} className="sr-only">
        Hoy es {formatLongDate(today)}
      </time>
      <div aria-hidden="true" className="flex w-full min-w-0 items-center gap-3 md:w-auto">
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
          <p className="text-xs text-muted-foreground">Hoy</p>
          <p className="text-lg font-semibold leading-tight [overflow-wrap:anywhere]">
            {weekdayLabel}
          </p>
        </div>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary-on-page">
          <CalendarDays className="size-5" aria-hidden="true" />
        </span>
      </div>
    </>
  )
  if (!href) return <div className={className}>{body}</div>
  return (
    <Link href={href} className={className}>
      {body}
    </Link>
  )
}
