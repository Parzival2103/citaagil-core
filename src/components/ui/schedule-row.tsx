import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { cn } from 'cn'
import { dayOf, formatLongDate, monthAbbrOf, weekdayAbbrOf } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'

/**
 * Fila de cita o evento. El bloque de fecha es decorativo; la fecha completa va en texto
 * solo para lectores, delante del nombre.
 */
export function ScheduleRow({
  href,
  date,
  title,
  meta,
  detail,
  metaIcon,
  tone = 'raised',
}: {
  href: string
  date: LocalDate
  title: string
  meta?: string
  detail?: string
  metaIcon?: ReactNode
  /** `raised`: tarjeta suelta. `inset`: celda hundida. `flush`: fila de una lista compartida. */
  tone?: 'raised' | 'inset' | 'flush'
}) {
  return (
    <li>
      <Link
        href={href}
        className={cn(
          'flex min-h-11 items-center gap-inset',
          tone === 'flush'
            ? 'min-h-20 rounded-none bg-transparent px-3 py-4'
            : cn(
                'rounded-card px-inset py-related',
                tone === 'raised' ? 'bg-card shadow-sm ring-1 ring-foreground/10' : 'bg-background',
              ),
        )}
      >
        <span className="sr-only">{formatLongDate(date)}. </span>
        <span
          aria-hidden="true"
          className={cn(
            'grid shrink-0 content-center justify-items-center gap-1 rounded-tile leading-none',
            tone === 'flush' ? 'h-auto min-h-16 w-14 px-1 py-2.5' : 'size-14 gap-tight',
            tone === 'inset' ? 'bg-card' : 'bg-muted',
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
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold leading-snug [overflow-wrap:anywhere]">
            {title}
          </span>
          {meta ? (
            <span className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {metaIcon ? (
                <span className="shrink-0 [&_svg]:size-3.5" aria-hidden="true">
                  {metaIcon}
                </span>
              ) : null}
              {meta}
            </span>
          ) : null}
          {detail ? (
            <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {detail}
            </span>
          ) : null}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  )
}

/** Lista compartida de Inicio, agenda y citas: una superficie y filas con el mismo bloque de fecha. */
export function ScheduleList({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-card bg-card shadow-sm ring-1 ring-foreground/10">
      <ul className="divide-y divide-border">{children}</ul>
    </div>
  )
}
