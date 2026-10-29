import type { EventStatus } from '@/generated/prisma/enums'

/**
 * Mapeo estado → color de datos reales (V2). No reutiliza `src/modules/prototypes/status.ts`
 * (solo `/prototipo/*` con fixtures), pero usa los mismos tokens nombrados que V0.5 aprobó.
 * V0.5 pintaba `bloqueo` con `muted-foreground`, el token que V1 asignó después a "Interés"; como
 * dos tipos no pueden compartir punto, `bloqueo` pasa a `bg-foreground`.
 */
export type CalendarKind = 'interes' | 'apartado' | 'confirmado' | 'realizado' | 'bloqueo'

export const CALENDAR_ORDER: readonly CalendarKind[] = [
  'interes',
  'apartado',
  'confirmado',
  'realizado',
  'bloqueo',
]

export const CALENDAR_PAINT: Record<
  CalendarKind,
  { label: string; dot: string; rail: string; one: string; many: string }
> = {
  interes: {
    label: 'Interés',
    dot: 'bg-muted-foreground',
    rail: 'border-l-muted-foreground',
    one: 'con interés',
    many: 'con interés',
  },
  apartado: {
    label: 'Apartado',
    dot: 'bg-warning',
    rail: 'border-l-warning',
    one: 'apartado',
    many: 'apartados',
  },
  confirmado: {
    label: 'Confirmado',
    dot: 'bg-info',
    rail: 'border-l-info',
    one: 'confirmado',
    many: 'confirmados',
  },
  realizado: {
    label: 'Realizado',
    dot: 'bg-success',
    rail: 'border-l-success',
    one: 'realizado',
    many: 'realizados',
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
      return 'interes'
    case 'HOLD':
      return 'apartado'
    case 'CONFIRMED':
      return 'confirmado'
    case 'COMPLETED':
      return 'realizado'
    default:
      return null
  }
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
