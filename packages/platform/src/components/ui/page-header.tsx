import Link from 'next/link'
import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  meta,
  titleAddon,
  backHref,
  backLabel = 'Volver',
  actions,
  titleAction,
}: {
  title: string
  description?: string
  /** Contenido adicional bajo la descripción, por ejemplo la tarjeta de fecha de Inicio. */
  meta?: ReactNode
  /** Junto al título, por ejemplo el estado de una cita. */
  titleAddon?: ReactNode
  backHref?: string
  backLabel?: string
  actions?: ReactNode
  /** Misma fila que el título, pegada a la derecha. */
  titleAction?: ReactNode
}) {
  return (
    <div className="mb-4 flex flex-col gap-3 md:mb-6 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 w-full">
        {backHref ? (
          <Link
            href={backHref}
            className="mb-2 inline-flex min-h-11 items-center font-semibold text-primary-on-page"
          >
            {backLabel}
          </Link>
        ) : null}
        <div className="flex min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-x-3">
            <h1 className="min-w-0 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
              {title}
            </h1>
            {titleAddon ? <div className="shrink-0">{titleAddon}</div> : null}
          </div>
          {titleAction ? <div className="shrink-0">{titleAction}</div> : null}
        </div>
        {description ? <p className="mt-1 text-muted-foreground">{description}</p> : null}
        {meta ? <div className="mt-3 min-w-0">{meta}</div> : null}
      </div>
      {actions ? (
        <div role="group" aria-label="Acciones" className="flex flex-wrap gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  )
}
