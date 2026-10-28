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

const surfaceClass =
  'relative block min-w-0 rounded-card bg-card px-3 py-3 pr-9 text-card-foreground shadow-sm ring-1 ring-foreground/10'

export function KpiCard({
  label,
  value,
  href,
  figures,
  note,
}: {
  label: string
  value: string
  href?: string
  figures?: readonly { label: string; value: string }[]
  note?: string
}) {
  const body = (
    <>
      <span className="block text-sm text-muted-foreground">{label}</span>
      {figures ? (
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
      )}
      {note ? <span className="mt-1 block text-xs text-muted-foreground">{note}</span> : null}
      {href ? (
        <ChevronRight
          className="absolute top-3 right-3 size-4 text-muted-foreground"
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
