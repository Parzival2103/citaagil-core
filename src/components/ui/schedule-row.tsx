import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { cn } from 'cn'
import { formatLongDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import { DateMark } from '@/components/ui/date-mark'

/**
 * Fila de cita o evento. El bloque de fecha es decorativo; la fecha completa va en texto
 * solo para lectores, delante del nombre.
 */
export function ScheduleRow({
  href,
  date,
  title,
  aside,
  meta,
  detail,
  metaIcon,
  tone = 'raised',
  mark,
}: {
  /** Sin enlace la fila es la vista: no abre un detalle vacío. */
  href?: string | null
  date: LocalDate
  title: string
  /** Vendedor, a la derecha del nombre. */
  aside?: string
  meta?: string
  detail?: string
  metaIcon?: ReactNode
  /** `raised`: tarjeta suelta. `inset`: celda hundida. `flush`: fila de una lista compartida. */
  tone?: 'raised' | 'inset' | 'flush'
  /** Franja del estado, por ejemplo `border-l-info`. El texto del estado sigue en `meta`. */
  mark?: string
}) {
  const className = cn(
    'flex min-h-11 items-center gap-inset border-l-4 border-l-transparent',
    mark,
    tone === 'flush'
      ? 'min-h-20 rounded-none bg-transparent px-3 py-4'
      : cn(
          'rounded-card px-inset py-related',
          tone === 'raised' ? 'bg-card shadow-sm ring-1 ring-foreground/10' : 'bg-background',
        ),
  )
  const body = (
    <>
      <span className="sr-only">{formatLongDate(date)}. </span>
      <DateMark
        date={date}
        className={cn(tone === 'flush' ? 'h-auto min-h-16 w-14 px-1 py-2.5' : 'size-14 gap-tight')}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold leading-snug [overflow-wrap:anywhere]">
          {title}
        </span>
        {meta ? (
          <span className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {metaIcon ? (
              <span className="shrink-0 text-primary-on-page [&_svg]:size-3.5" aria-hidden="true">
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
      {aside ? (
        <span className="max-w-[40%] shrink-0 text-right text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {aside}
        </span>
      ) : null}
      {href ? (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      ) : null}
    </>
  )
  return (
    <li>
      {href ? (
        <Link href={href} className={className}>
          {body}
        </Link>
      ) : (
        <div className={className}>{body}</div>
      )}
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
