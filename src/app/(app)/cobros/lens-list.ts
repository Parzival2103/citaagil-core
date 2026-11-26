import { instantToLocal, type LocalDate } from '@/lib/time'

/** Cuántos movimientos se ven sin abrir «Ver todos» (H-0030). */
export const RECENT_COUNT = 5

type ListRow = {
  effectiveAt: string
  recordedAt: string
  sourceId: string
  signedAmount: string
}

/** Fecha efectiva descendente; empate por fecha de captura descendente y luego por id. */
export function sortRecentFirst<T extends ListRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    if (a.effectiveAt !== b.effectiveAt) return a.effectiveAt < b.effectiveAt ? 1 : -1
    if (a.recordedAt !== b.recordedAt) return a.recordedAt < b.recordedAt ? 1 : -1
    if (a.sourceId === b.sourceId) return 0
    return a.sourceId < b.sourceId ? 1 : -1
  })
}

export function splitRecent<T extends ListRow>(
  rows: readonly T[],
  count: number = RECENT_COUNT,
): { recent: T[]; rest: T[] } {
  const sorted = sortRecentFirst(rows)
  return { recent: sorted.slice(0, count), rest: sorted.slice(count) }
}

export type DayGroup<T> = { day: LocalDate; rows: T[]; net: bigint }

/** Agrupa filas ya ordenadas (recientes primero) por día local; el `Map` conserva ese orden. */
export function groupByDay<T extends ListRow>(rows: readonly T[], timeZone: string): DayGroup<T>[] {
  const groups = new Map<LocalDate, DayGroup<T>>()
  for (const row of rows) {
    const day = instantToLocal(new Date(row.effectiveAt), timeZone).date
    const group = groups.get(day) ?? { day, rows: [], net: 0n }
    group.rows.push(row)
    group.net += BigInt(row.signedAmount)
    groups.set(day, group)
  }
  return [...groups.values()]
}
