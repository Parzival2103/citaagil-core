export type HomeKpiId =
  | 'eventos-mes'
  | 'cobros-periodo' // V6
  | 'pendiente-7-30' // V6.5/V7

export type HomeKpi = {
  id: HomeKpiId
  label: string
  value: string
  href?: string
}

export type HomePending = {
  id: string
  title: string
  detail: string
  href: string
  tone: 'warning' | 'danger'
}

/** Solo métricas con fuente hoy. Un 0 es un dato; una métrica sin consulta no aparece. */
export function buildHomeKpis(input: { monthEvents: number; monthHref: string }): HomeKpi[] {
  return [
    {
      id: 'eventos-mes',
      label: 'Eventos del mes',
      value: String(input.monthEvents),
      // La explicación de qué estados suman vive en el catálogo y en el spec (REP-RN-01);
      // si hace falta ayuda, va en un recurso de ayuda, no en un párrafo dentro de la tarjeta.
      href: input.monthHref,
    },
  ]
}

/** El salón de la URL nunca se confía (CA-1): solo si está en el alcance de `listForCtx`. */
export function resolveVenue(
  salon: string | undefined,
  venues: readonly { id: string }[],
): string | 'todos' {
  return salon && venues.some((v) => v.id === salon) ? salon : 'todos'
}
