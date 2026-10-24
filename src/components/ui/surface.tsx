import type { ReactNode } from 'react'
import { cn } from 'cn'

/**
 * Superficie de nivel 1: tarjeta principal sobre el fondo de la página (nivel 0).
 * Radio amplio y sombra suave. Los controles y celdas que van dentro usan el fondo
 * de página o `muted` para leerse como nivel 2. No anidar otra superficie igual.
 */
export function Surface({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      data-slot="surface"
      className={cn(
        'rounded-3xl bg-card px-3 py-4 shadow-md ring-1 ring-foreground/10 sm:px-4 md:p-6',
        className,
      )}
    >
      {children}
    </div>
  )
}
