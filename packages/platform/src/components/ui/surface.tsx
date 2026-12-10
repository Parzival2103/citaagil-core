import type { ReactNode } from 'react'
import { cn } from 'cn'

/** Panel de sección sobre el fondo de página: radio de superficie, padding de tarjeta. */
export const surfacePanelClass = 'rounded-surface bg-muted/50 p-card'

/** Lista de tarjetas: 8 px entre filas. */
export const listStackClass = 'grid gap-related'

/** Fila elevada (nivel 2) sobre el fondo o un panel. El contenido va en horizontal. */
export const raisedRowClass =
  'flex min-h-11 items-center gap-inset rounded-card bg-card px-inset py-related shadow-sm ring-1 ring-foreground/10'

/** Tarjeta de varias líneas (abono, documento, historial). */
export const raisedStackClass =
  'grid min-h-11 gap-tight rounded-card bg-card px-inset py-inset shadow-sm ring-1 ring-foreground/10'

/** Fila hundida dentro de una superficie blanca. */
export const insetRowClass = 'block min-h-11 rounded-card bg-background px-inset py-inset'

/**
 * Superficie de nivel 1: tarjeta principal sobre el fondo de la página (nivel 0).
 * El padding horizontal en móvil es 12 px (`inset`): con 16 px la celda del mes baja de 44 px.
 */
export function Surface({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      data-slot="surface"
      className={cn(
        'rounded-surface bg-card px-inset py-card shadow-md ring-1 ring-foreground/10 sm:px-card md:p-section',
        className,
      )}
    >
      {children}
    </div>
  )
}
