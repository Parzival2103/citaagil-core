import { formatLongDate } from '@/lib/calendar-format'
import type { Tx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import { pgErrorCode } from '@/lib/pg-error'
import type { LocalDate } from '@/lib/time'
import type { Period } from './period'

/** Salón y fecha que el usuario reconoce, para el mensaje de choque (CA-2). */
export type OverlapLabel = { venueName: string; date: LocalDate }

/** `23P01` de `occupancies_no_overlap` (I-01). Lleva salón e intervalo para la expiración en línea. */
export class OccupancyOverlapError extends ConflictError {
  constructor(
    public readonly venueId: string,
    public readonly period: Period,
    label: OverlapLabel,
  ) {
    super(
      'OCCUPANCY_CONFLICT',
      `${label.venueName} ya está ocupado el ${formatLongDate(label.date)}`,
    )
  }
}

function rethrowOverlap(e: unknown, venueId: string, period: Period, label: OverlapLabel): never {
  if (pgErrorCode(e) === '23P01') throw new OccupancyOverlapError(venueId, period, label)
  throw e
}

/**
 * Único escritor de `occupancies`. Recibe la `tx` del caso de uso (§5.4) y nunca abre la suya.
 * `period` siempre semiabierto `[start, end)` desde instantes ISO (I-01b).
 */
export const schedulingService = {
  async insertEventOccupancy(
    tx: Tx,
    p: {
      eventId: string
      venueId: string
      period: Period
      createdById: string | null
      label: OverlapLabel
    },
  ): Promise<void> {
    try {
      await tx.$executeRaw`
        INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_by_id, created_at)
        VALUES (gen_random_uuid()::text, ${p.venueId},
          tstzrange(${p.period.start.toISOString()}::timestamptz, ${p.period.end.toISOString()}::timestamptz, '[)'),
          'EVENT', ${p.eventId}, ${p.createdById}, now())`
    } catch (e) {
      rethrowOverlap(e, p.venueId, p.period, p.label)
    }
  },

  /** Reprogramar: salón y periodo en UNA sentencia, para que la exclusión vea solo el estado final. */
  async moveEventOccupancy(
    tx: Tx,
    p: { eventId: string; venueId: string; period: Period; label: OverlapLabel },
  ): Promise<void> {
    let count: number
    try {
      count = await tx.$executeRaw`
        UPDATE occupancies SET venue_id = ${p.venueId},
          period = tstzrange(${p.period.start.toISOString()}::timestamptz, ${p.period.end.toISOString()}::timestamptz, '[)')
        WHERE event_id = ${p.eventId}`
    } catch (e) {
      rethrowOverlap(e, p.venueId, p.period, p.label)
    }
    if (count !== 1) throw new Error(`I-02: el evento ${p.eventId} no tiene ocupación que mover`)
  },

  deleteEventOccupancy(tx: Tx, eventId: string): Promise<number> {
    return tx.$executeRaw`DELETE FROM occupancies WHERE event_id = ${eventId}`
  },

  async occupancyEndOf(tx: Tx, eventId: string): Promise<Date | null> {
    const rows = await tx.$queryRaw<{ end: Date }[]>`
      SELECT upper(period) AS "end" FROM occupancies WHERE event_id = ${eventId}`
    return rows[0]?.end ?? null
  },

  async insertAdminBlock(
    tx: Tx,
    p: {
      venueId: string
      period: Period
      reason: string
      createdById: string | null
      label: OverlapLabel
    },
  ): Promise<string> {
    try {
      const rows = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO occupancies (id, venue_id, period, kind, reason, created_by_id, created_at)
        VALUES (gen_random_uuid()::text, ${p.venueId},
          tstzrange(${p.period.start.toISOString()}::timestamptz, ${p.period.end.toISOString()}::timestamptz, '[)'),
          'ADMIN_BLOCK', ${p.reason}, ${p.createdById}, now())
        RETURNING id`
      return rows[0]!.id
    } catch (e) {
      rethrowOverlap(e, p.venueId, p.period, p.label)
    }
  },

  async lockAdminBlock(
    tx: Tx,
    occupancyId: string,
  ): Promise<{ venueId: string; reason: string | null } | null> {
    const rows = await tx.$queryRaw<{ venue_id: string; reason: string | null }[]>`
      SELECT venue_id, reason FROM occupancies
      WHERE id = ${occupancyId} AND kind = 'ADMIN_BLOCK' FOR UPDATE`
    const row = rows[0]
    return row ? { venueId: row.venue_id, reason: row.reason } : null
  },

  async deleteAdminBlock(tx: Tx, occupancyId: string): Promise<void> {
    await tx.$executeRaw`DELETE FROM occupancies WHERE id = ${occupancyId} AND kind = 'ADMIN_BLOCK'`
  },
}
