import type { EventStatus } from '@/generated/prisma/enums'
import { authorize, inScope, type Ctx } from '@/lib/authz'
import { Prisma, prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { addLocalDays, startOfLocalDay, type LocalDate } from '@/lib/time'
import { estadosDelDia } from './domain/sugerencias'
import { localDatesCovered, type Period } from './period'

export type BlockRow = {
  id: string
  venueId: string
  venueName: string
  reason: string | null
  start: Date
  end: Date
  dates: LocalDate[]
}

export type EventOccupancyRow = {
  eventId: string
  status: EventStatus
  customerName: string
  venueName: string
  eventDate: LocalDate
  dates: LocalDate[]
}

/** Selector de salón AND alcance del usuario, igual que `venueScopeAnd` de `events/queries.ts`. */
function venueClause(ctx: Ctx, venueId: string | 'todos'): Prisma.Sql {
  const parts: Prisma.Sql[] = []
  if (venueId !== 'todos') parts.push(Prisma.sql`AND o.venue_id = ${venueId}`)
  if (ctx.venueIds !== 'ALL') {
    parts.push(
      ctx.venueIds.length === 0
        ? Prisma.sql`AND false`
        : Prisma.sql`AND o.venue_id IN (${Prisma.join(ctx.venueIds)})`,
    )
  }
  return parts.length === 0 ? Prisma.empty : Prisma.join(parts, ' ')
}

const isoRange = (p: Period) => [p.start.toISOString(), p.end.toISOString()] as const

export const schedulingQueries = {
  /** D-31: estado de cada día del rango para la página pública. Sin ctx ni datos del evento. */
  async publicDayStates(p: {
    venueId: string
    modo: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
    desde: LocalDate
    hasta: LocalDate
    timeZone: string
  }) {
    const eventos = await prisma.event.findMany({
      where: {
        venueId: p.venueId,
        status: { in: ['HOLD', 'CONFIRMED', 'COMPLETED'] },
        eventDate: { gte: p.desde, lte: p.hasta },
      },
      select: { eventDate: true },
    })
    const ini = startOfLocalDay(p.desde, p.timeZone)
    const fin = startOfLocalDay(addLocalDays(p.hasta, 1), p.timeZone)
    const periodos = await prisma.$queryRaw<
      { start: Date; end: Date; kind: 'EVENT' | 'ADMIN_BLOCK' }[]
    >`
      SELECT lower(period) AS start, upper(period) AS "end", kind::text AS kind FROM occupancies
      WHERE venue_id = ${p.venueId}
        AND period && tstzrange(${ini}::timestamptz, ${fin}::timestamptz, '[)')`
    return estadosDelDia({ ...p, eventos, periodos })
  },
  /** Bloqueos administrativos que tocan las fechas locales `[from, toExclusive)`. */
  async listBlocks(
    ctx: Ctx,
    venueId: string | 'todos',
    from: LocalDate,
    toExclusive: LocalDate,
    timeZone: string,
  ): Promise<BlockRow[]> {
    authorize(ctx, 'venue.read')
    const [rangeStart, rangeEnd] = isoRange({
      start: startOfLocalDay(from, timeZone),
      end: startOfLocalDay(toExclusive, timeZone),
    })
    const rows = await prisma.$queryRaw<
      {
        id: string
        venue_id: string
        venue_name: string
        reason: string | null
        start: Date
        end: Date
      }[]
    >`
      SELECT o.id, o.venue_id, v.name AS venue_name, o.reason,
        lower(o.period) AS start, upper(o.period) AS "end"
      FROM occupancies o JOIN venues v ON v.id = o.venue_id
      WHERE o.kind = 'ADMIN_BLOCK'
        AND o.period && tstzrange(${rangeStart}::timestamptz, ${rangeEnd}::timestamptz, '[)')
        ${venueClause(ctx, venueId)}
      ORDER BY lower(o.period), o.id`
    return rows.map((r) => ({
      id: r.id,
      venueId: r.venue_id,
      venueName: r.venue_name,
      reason: r.reason,
      start: r.start,
      end: r.end,
      dates: localDatesCovered({ start: r.start, end: r.end }, timeZone).filter(
        (d) => d >= from && d < toExclusive,
      ),
    }))
  },

  /** Ocupaciones de evento que tocan las fechas locales `[from, toExclusive)` (C-6). */
  async listEventOccupancies(
    ctx: Ctx,
    venueId: string | 'todos',
    from: LocalDate,
    toExclusive: LocalDate,
    timeZone: string,
  ): Promise<EventOccupancyRow[]> {
    authorize(ctx, 'venue.read')
    const [rangeStart, rangeEnd] = isoRange({
      start: startOfLocalDay(from, timeZone),
      end: startOfLocalDay(toExclusive, timeZone),
    })
    const rows = await prisma.$queryRaw<
      {
        event_id: string
        status: EventStatus
        customer_name: string
        venue_name: string
        event_date: string
        start: Date
        end: Date
      }[]
    >`
      SELECT o.event_id, e.status::text AS status, c.name AS customer_name, v.name AS venue_name,
        e.event_date, lower(o.period) AS start, upper(o.period) AS "end"
      FROM occupancies o
      JOIN events e ON e.id = o.event_id
      JOIN customers c ON c.id = e.customer_id
      JOIN venues v ON v.id = o.venue_id
      WHERE o.kind = 'EVENT'
        AND o.period && tstzrange(${rangeStart}::timestamptz, ${rangeEnd}::timestamptz, '[)')
        ${venueClause(ctx, venueId)}
      ORDER BY lower(o.period), o.event_id`
    return rows.map((r) => ({
      eventId: r.event_id,
      status: r.status,
      customerName: r.customer_name,
      venueName: r.venue_name,
      eventDate: r.event_date,
      dates: localDatesCovered({ start: r.start, end: r.end }, timeZone).filter(
        (d) => d >= from && d < toExclusive,
      ),
    }))
  },

  async getEventOccupancy(ctx: Ctx, eventId: string): Promise<Period | null> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { venueId: true },
    })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId))
      throw new ForbiddenError('Este salón está fuera de tu alcance')
    const rows = await prisma.$queryRaw<{ start: Date; end: Date }[]>`
      SELECT lower(period) AS start, upper(period) AS "end" FROM occupancies WHERE event_id = ${eventId}`
    const row = rows[0]
    return row ? { start: row.start, end: row.end } : null
  },

  /**
   * Interna (sin `ctx`): apartados vencidos cuya ocupación pisa `period` en `venueId` (P-03).
   * `hold_expires_at` es `timestamp` sin zona (convención Prisma, UTC): se compara con Prisma,
   * no en SQL crudo, para no depender del `TimeZone` de la sesión.
   */
  async findExpirableHoldsOverlapping(
    venueId: string,
    period: Period,
    now: Date,
  ): Promise<string[]> {
    const [start, end] = isoRange(period)
    const overlapping = await prisma.$queryRaw<{ event_id: string }[]>`
      SELECT event_id FROM occupancies
      WHERE venue_id = ${venueId} AND kind = 'EVENT'
        AND period && tstzrange(${start}::timestamptz, ${end}::timestamptz, '[)')`
    if (overlapping.length === 0) return []
    const rows = await prisma.event.findMany({
      where: {
        id: { in: overlapping.map((r) => r.event_id) },
        status: 'HOLD',
        holdExpiresAt: { lte: now },
      },
      select: { id: true },
      orderBy: { id: 'asc' },
    })
    return rows.map((r) => r.id)
  },

  /** Interna (worker `holds.expire`). */
  async listDueHoldIds(now: Date): Promise<string[]> {
    const rows = await prisma.event.findMany({
      where: { status: 'HOLD', holdExpiresAt: { lte: now } },
      select: { id: true },
      orderBy: { id: 'asc' },
    })
    return rows.map((r) => r.id)
  },

  /** Interna (worker `events.complete`): `CONFIRMED` cuya ocupación ya terminó (incluye buffer). */
  async listCompletableEventIds(now: Date): Promise<string[]> {
    const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT e.id FROM events e JOIN occupancies o ON o.event_id = e.id
      WHERE e.status = 'CONFIRMED' AND upper(o.period) <= ${now.toISOString()}::timestamptz
      ORDER BY e.id`
    return rows.map((r) => r.id)
  },
}
