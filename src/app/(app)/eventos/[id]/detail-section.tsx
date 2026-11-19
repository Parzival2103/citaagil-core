import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from 'cn'

/** Tarjeta de una fila (abono, documento, gasto) sobre el fondo de la pestaña. */
export const detailCardClass = 'rounded-card bg-card shadow-sm ring-1 ring-foreground/10'

/** Cuadro con el icono del tipo de fila, en el acento primario. */
export function IconTile({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-control bg-primary/10 text-primary-on-page',
        className,
      )}
    >
      <Icon className="size-5" />
    </span>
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
