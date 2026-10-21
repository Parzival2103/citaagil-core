const MINUTE = 60_000

export type Slot = { startsAt: Date; durationMin: number }

export function appointmentEnd(s: Slot): Date {
  return new Date(s.startsAt.getTime() + s.durationMin * MINUTE)
}

/**
 * D-07: `[inicio, fin)` contra las citas del mismo vendedor. Adyacentes no chocan; la cita que se
 * reprograma no choca consigo misma.
 */
export function findOverlap<T extends Slot & { id: string }>(
  candidate: Slot & { id?: string },
  others: readonly T[],
): T | null {
  const start = candidate.startsAt.getTime()
  const end = appointmentEnd(candidate).getTime()
  for (const o of others) {
    if (o.id === candidate.id) continue
    if (o.startsAt.getTime() < end && appointmentEnd(o).getTime() > start) return o
  }
  return null
}
