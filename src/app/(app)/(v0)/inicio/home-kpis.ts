export type HomeKpiId =
  | 'eventos-mes'
  | 'cobros-periodo' // D-33: cobrado de eventos del mes
  | 'flujo-neto' // D-33: resultado del mes (Max)
  | 'pendiente-7-30' // V6.5/V7

export type HomeKpi = {
  id: HomeKpiId
  label: string
  value: string
  href?: string
  /** Cuando existe, la tarjeta pinta estas líneas y `value` queda para el lector de pantalla. */
  figures?: readonly { label: string; value: string }[]
  /** Línea visible bajo las cifras. No sustituye el `value` del lector de pantalla. */
  note?: string
}

export type HomePending = {
  id: string
  title: string
  detail: string
  href: string
  tone: 'warning' | 'danger'
  /** Nombre de la persona, en neutro. El motivo sigue en `title` y se pinta con el tono. */
  person?: string
  /** Fecha corta, en texto secundario. */
  when?: string
  /** Contexto aparte del nombre, por ejemplo el tipo de documento. */
  context?: string
}

/** Solo métricas con fuente hoy. Un 0 es un dato; una métrica sin consulta no aparece. */
export function buildHomeKpis(input: {
  monthEvents: number
  monthHref: string
  collectedLabel?: string
  netLabel?: string
  pending?: { seven: string; thirty: string }
}): HomeKpi[] {
  const kpis: HomeKpi[] = [
    {
      id: 'eventos-mes',
      label: 'Eventos del mes',
      value: String(input.monthEvents),
      // La explicación de qué estados suman vive en el catálogo y en el spec (REP-RN-01);
      // si hace falta ayuda, va en un recurso de ayuda, no en un párrafo dentro de la tarjeta.
      href: input.monthHref,
    },
  ]
  if (input.collectedLabel !== undefined) {
    kpis.push({
      id: 'cobros-periodo',
      label: 'Cobrado de eventos del mes',
      value: input.collectedLabel,
      href: '/cobros?tab=movimientos',
    })
  }
  if (input.netLabel !== undefined) {
    kpis.push({
      id: 'flujo-neto',
      label: 'Resultado del mes',
      value: input.netLabel,
      href: '/cobros?tab=movimientos',
    })
  }
  if (input.pending) {
    kpis.push({
      id: 'pendiente-7-30',
      label: 'Pendiente a 30 días',
      href: '/reportes',
      value: input.pending.thirty,
    })
  }
  return kpis
}

/** El salón de la URL nunca se confía (CA-1): solo si está en el alcance de `listForCtx`. */
export function resolveVenue(
  salon: string | undefined,
  venues: readonly { id: string }[],
): string | 'todos' {
  return salon && venues.some((v) => v.id === salon) ? salon : 'todos'
}
