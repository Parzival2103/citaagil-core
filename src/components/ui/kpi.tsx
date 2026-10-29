import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { cn } from 'cn'

/**
 * Tamaño del importe en un KPI. Siempre se pinta el texto completo (`formatMoney`,
 * con centavos): no hay abreviatura ni puntos suspensivos. La talla baja con la
 * longitud para que la cifra quepa en la media columna de un teléfono de 375 px.
 */
export function kpiFigureClass(value: string): string {
  const n = value.length
  if (n <= 8) return 'text-2xl'
  if (n <= 11) return 'text-lg lg:text-2xl'
  if (n <= 14) return 'text-sm sm:text-base lg:text-xl'
  return 'text-xs sm:text-sm lg:text-base'
}

export type KpiTone = 'primary' | 'success' | 'info' | 'warning' | 'lilac'

const TONE: Record<KpiTone, { card: string; mark: string }> = {
  primary: { card: 'bg-primary/15', mark: 'bg-primary/20 text-primary-on-page' },
  success: { card: 'bg-success/15', mark: 'bg-success/25 text-success' },
  info: { card: 'bg-info/15', mark: 'bg-info/25 text-info' },
  warning: { card: 'bg-warning/20', mark: 'bg-warning/30 text-warning' },
  lilac: {
    card: 'bg-[color-mix(in_srgb,var(--lilac)_18%,transparent)]',
    mark: 'bg-[color-mix(in_srgb,var(--lilac)_32%,transparent)] text-[var(--lilac)]',
  },
}

export function KpiCard({
  label,
  value,
  href,
  figures,
  note,
  icon,
  tone,
}: {
  label: string
  value: string
  href?: string
  figures?: readonly { label: string; value: string }[]
  note?: string
  icon?: ReactNode
  tone?: KpiTone
}) {
  const paint = tone ? TONE[tone] : null
  const surfaceClass = cn(
    'relative flex min-h-11 min-w-0 items-center gap-3 rounded-card px-3 py-3 text-card-foreground ring-1 ring-foreground/10',
    paint ? paint.card : 'bg-card shadow-sm',
    href ? 'pr-8' : null,
  )
  const figuresBlock = figures ? (
    <span className="mt-1 grid grid-cols-2 gap-3">
      {figures.map((figure) => (
        <span key={figure.label} className="min-w-0">
          <span className="block text-xs text-muted-foreground">{figure.label}</span>
          <span
            className={cn(
              'block min-w-0 font-semibold tabular-nums leading-tight',
              kpiFigureClass(figure.value),
            )}
          >
            {figure.value}
          </span>
        </span>
      ))}
    </span>
  ) : (
    <span
      className={cn(
        'mt-0.5 block min-w-0 font-semibold tabular-nums leading-tight',
        kpiFigureClass(value),
      )}
    >
      {value}
    </span>
  )
  const body = (
    <>
      {icon && paint ? (
        <span
          className={cn('grid size-10 shrink-0 place-items-center rounded-full', paint.mark)}
          aria-hidden="true"
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted-foreground">{label}</span>
        {figuresBlock}
        {note ? <span className="mt-1 block text-xs text-muted-foreground">{note}</span> : null}
      </span>
      {href ? (
        <ChevronRight
          className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
      ) : null}
    </>
  )
  if (!href) return <div className={surfaceClass}>{body}</div>
  return (
    <Link href={href} className={surfaceClass}>
      {body}
    </Link>
  )
}
