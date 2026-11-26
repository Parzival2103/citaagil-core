import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { cn } from 'cn'

/**
 * Tamaño del importe en un KPI. Siempre se pinta el texto completo (`formatMoney`,
 * con centavos): no hay abreviatura ni puntos suspensivos. La cifra va en su propia fila,
 * a todo el ancho de la tarjeta (sin icono ni chevron al lado), pero la media columna de un
 * teléfono de 390 px (~173 px, 149 de texto) no admite `text-2xl` desde 9 caracteres con
 * margen: `$238,598.07` (11) queda a menos de 12 px del borde. Por eso baja en tres pasos desde
 * 9 caracteres; `xl:` devuelve un paso mayor cuando la rejilla de 4 columnas da más ancho.
 * La talla nunca crece con la longitud.
 */
export function kpiFigureClass(value: string): string {
  const n = value.length
  if (n <= 8) return 'text-2xl'
  if (n <= 11) return 'text-xl xl:text-2xl'
  if (n <= 14) return 'text-base xl:text-xl'
  return 'text-sm xl:text-base'
}

export type KpiTone = 'primary' | 'success' | 'info' | 'warning' | 'lilac'

/**
 * Las tonalidades fijas usan los tokens `--kpi-*` (solo para estas tarjetas). `primary` depende
 * del color de marca de cada instalación: se mezcla con la superficie de la tarjeta.
 */
const TONE: Record<KpiTone, { card: string; mark: string }> = {
  primary: {
    card: 'bg-[color-mix(in_srgb,var(--primary)_14%,var(--card))]',
    mark: 'bg-[color-mix(in_srgb,var(--primary)_26%,var(--card))] text-primary-on-page',
  },
  success: { card: 'bg-kpi-success-bg', mark: 'bg-kpi-success-tile text-kpi-success-fg' },
  info: { card: 'bg-info/15', mark: 'bg-info/25 text-info' },
  warning: { card: 'bg-kpi-warning-bg', mark: 'bg-kpi-warning-tile text-kpi-warning-fg' },
  lilac: { card: 'bg-kpi-lilac-bg', mark: 'bg-kpi-lilac-tile text-kpi-lilac-fg' },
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
  // La tarjeta llena su celda (`h-full w-full`): en la rejilla de Inicio las tarjetas de una fila
  // se estiran a la más alta. La cifra baja con `mt-auto` para que queden alineadas abajo.
  const surfaceClass = cn(
    'flex h-full min-h-11 w-full min-w-0 flex-col gap-2 rounded-card px-3 py-3 text-card-foreground ring-1 ring-foreground/10',
    paint ? paint.card : 'bg-card shadow-sm',
  )
  const figuresBlock = figures ? (
    <span className="mt-auto grid grid-cols-2 gap-3">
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
      data-kpi-figure=""
      className={cn(
        'mt-auto block min-w-0 font-semibold tabular-nums leading-tight',
        kpiFigureClass(value),
      )}
    >
      {value}
    </span>
  )
  const body = (
    <>
      <span className="flex items-center gap-3">
        {icon && paint ? (
          <span
            className={cn('grid size-10 shrink-0 place-items-center rounded-full', paint.mark)}
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 text-sm text-muted-foreground">{label}</span>
        {href ? (
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        ) : null}
      </span>
      {figuresBlock}
      {note ? <span className="block text-xs text-muted-foreground">{note}</span> : null}
    </>
  )
  if (!href) {
    return (
      <div data-kpi-card="" className={surfaceClass}>
        {body}
      </div>
    )
  }
  return (
    <Link href={href} data-kpi-card="" className={surfaceClass}>
      {body}
    </Link>
  )
}
