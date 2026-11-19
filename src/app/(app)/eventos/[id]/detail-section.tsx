import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from 'cn'

/** Tarjeta de una fila (abono, documento, gasto) sobre el fondo de la pestaña. */
export const detailCardClass = 'rounded-card bg-card shadow-sm ring-1 ring-foreground/10'

const TILE_TONE = {
  primary: 'bg-primary/10 text-primary-on-page',
  muted: 'bg-muted text-muted-foreground',
  warning: 'bg-warning/20 text-warning',
  danger: 'bg-[color-mix(in_oklab,var(--danger)_18%,transparent)] text-[var(--danger)]',
} as const

/** Cuadro con el icono del tipo de fila; por omisión en el acento primario. */
export function IconTile({
  icon: Icon,
  tone = 'primary',
  className,
}: {
  icon: LucideIcon
  tone?: keyof typeof TILE_TONE
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-control',
        TILE_TONE[tone],
        className,
      )}
    >
      <Icon className="size-5" />
    </span>
  )
}

/** Tarjeta de una acción con formulario (reprogramar, cancelar, cambiar vendedor…). */
export const actionCardClass = cn(detailCardClass, 'grid gap-3 p-inset sm:p-card')

/** Cabecera de una acción: icono, título (h4 dentro de la sección) y una línea de qué hace. */
export function ActionHeader({
  icon,
  title,
  description,
  tone = 'primary',
}: {
  icon: LucideIcon
  title: string
  description?: string
  tone?: keyof typeof TILE_TONE
}) {
  return (
    <div className="flex items-start gap-3">
      <IconTile icon={icon} tone={tone} />
      <div className="grid min-w-0 gap-0.5">
        <h4 className="font-semibold [overflow-wrap:anywhere]">{title}</h4>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
    </div>
  )
}

/** Encabezado de una pestaña del detalle: icono, título y una línea de qué hay. */
export function TabIntro({
  icon,
  title,
  description,
}: {
  icon: LucideIcon
  title: string
  description: string
}) {
  return (
    <header className="flex items-center gap-3">
      <IconTile icon={icon} className="size-12 [&_svg]:size-6" />
      <div className="min-w-0">
        <h2 className="text-xl font-semibold sm:text-2xl">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
    </header>
  )
}

/** Sección de una pestaña: icono redondo, título y, si la hay, su acción a la derecha. */
export function TabSection({
  id,
  icon,
  title,
  action,
  children,
}: {
  id: string
  icon: LucideIcon
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="grid content-start gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <IconTile icon={icon} className="size-9 rounded-full [&_svg]:size-[1.125rem]" />
          <h3 id={id} className="text-lg font-semibold">
            {title}
          </h3>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
