import type { ProtoStatus } from './fixtures'

/** Orden de presentación consistente (leyenda del mes, filtro, etc.). */
export const STATUS_ORDER: readonly ProtoStatus[] = [
  'apartado',
  'confirmado',
  'realizado',
  'bloqueo',
]

export type StatusPaint = {
  label: string
  /** Punto de la leyenda y del mes (`bg-*`). */
  dot: string
  /** Borde de la insignia de estado (`border-*`). */
  border: string
  /** Texto de la insignia de estado (`text-*`). */
  text: string
}

/**
 * Único mapeo estado → color de los prototipos. `event-view.tsx`, `inicio-view.tsx`,
 * `calendario/page.tsx` y `month-grid.tsx` tenían cada uno su propia copia (`STATUS_WORD`,
 * `STATUS_CLASS`, `STATUS_LABEL`, `toneClass`, `DOT`, `LEGEND`); dos de ellas usaban sintaxis
 * distinta (valores arbitrarios `[var(--warning)]` contra utilidades nombradas `warning`) que
 * solo coincidían visualmente porque `globals.css` alía esos tokens. Usa siempre utilidades
 * nombradas: son la única fuente de verdad.
 */
export const STATUS_PAINT: Record<ProtoStatus, StatusPaint> = {
  apartado: {
    label: 'Apartado',
    dot: 'bg-warning',
    border: 'border-warning',
    text: 'text-warning',
  },
  confirmado: { label: 'Confirmado', dot: 'bg-info', border: 'border-info', text: 'text-info' },
  realizado: {
    label: 'Realizado',
    dot: 'bg-success',
    border: 'border-success',
    text: 'text-success',
  },
  bloqueo: {
    label: 'Bloqueo',
    dot: 'bg-muted-foreground',
    border: 'border-muted-foreground',
    text: 'text-muted-foreground',
  },
}

/** Clases de borde + texto para la insignia de estado inline. */
export function statusBadgeClass(status: ProtoStatus): string {
  const paint = STATUS_PAINT[status]
  return `${paint.border} ${paint.text}`
}
