import type { EventStatus } from '@/generated/prisma/enums'

/**
 * Mapeo estado → color de datos reales. No reutiliza `src/modules/prototypes/status.ts`
 * (solo `/prototipo/*` con fixtures). El calendario agrupa en tres tipos (2026-11-14, a pedido
 * del usuario): Apartado (rojo, evento confirmado o realizado), Pendiente (amarillo, borradores,
 * cotizaciones y apartados sin confirmar —estos sí ocupan la fecha—) y Bloqueo (negro). El rojo y
 * el amarillo son los tokens `mark-*`, vivos, y no los `danger`/`warning` de texto, que se ven
 * vino y café.
 */
export type CalendarKind = 'apartado' | 'pendiente' | 'bloqueo'

export const CALENDAR_ORDER: readonly CalendarKind[] = ['apartado', 'pendiente', 'bloqueo']

export const CALENDAR_PAINT: Record<
  CalendarKind,
  { label: string; dot: string; rail: string; one: string; many: string }
> = {
  apartado: {
    label: 'Apartado',
    dot: 'bg-mark-danger',
    rail: 'border-l-mark-danger',
    one: 'apartado',
    many: 'apartados',
  },
  pendiente: {
    label: 'Pendiente',
    dot: 'bg-mark-warning',
    rail: 'border-l-mark-warning',
    one: 'pendiente',
    many: 'pendientes',
  },
  bloqueo: {
    label: 'Bloqueo',
    dot: 'bg-foreground',
    rail: 'border-l-foreground',
    one: 'bloqueo',
    many: 'bloqueos',
  },
}

/** `EXPIRED` y `CANCELLED` no ocupan ni se muestran en el calendario. */
export function calendarKindOf(status: EventStatus): CalendarKind | null {
  switch (status) {
    case 'DRAFT':
    case 'QUOTED':
    case 'HOLD':
      return 'pendiente'
    case 'CONFIRMED':
    case 'COMPLETED':
      return 'apartado'
    default:
      return null
  }
}

/** D-9: vencido y cancelado solo se pintan cuando el registro ya es fila de un compañero. */
export function includeOnCalendar(item: {
  visibility: 'full' | 'row'
  status: EventStatus
}): boolean {
  if (item.visibility === 'row') return true
  return calendarKindOf(item.status) !== null
}

/** Texto que acompaña a los puntos de un día (D-25: etiqueta además de color). */
export function daySummary(kinds: readonly CalendarKind[]): string {
  if (kinds.length === 0) return 'libre'
  return CALENDAR_ORDER.flatMap((kind) => {
    const n = kinds.filter((k) => k === kind).length
    if (n === 0) return []
    return [`${n} ${n === 1 ? CALENDAR_PAINT[kind].one : CALENDAR_PAINT[kind].many}`]
  }).join(', ')
}

/** Insignia de estado del evento (Detalle y ficha de cliente). */
export const EVENT_STATUS_PAINT: Record<
  EventStatus,
  { label: string; border: string; text: string }
> = {
  DRAFT: { label: 'Borrador', border: 'border-muted-foreground', text: 'text-muted-foreground' },
  QUOTED: { label: 'Cotizado', border: 'border-foreground', text: 'text-foreground' },
  HOLD: { label: 'Apartado', border: 'border-warning', text: 'text-warning' },
  CONFIRMED: { label: 'Confirmado', border: 'border-info', text: 'text-info' },
  COMPLETED: { label: 'Realizado', border: 'border-success', text: 'text-success' },
  CANCELLED: { label: 'Cancelado', border: 'border-destructive', text: 'text-destructive' },
  EXPIRED: {
    label: 'Vencido',
    border: 'border-dashed border-warning',
    text: 'text-muted-foreground',
  },
}
