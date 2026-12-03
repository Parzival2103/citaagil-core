import type { EventStatus } from '@/generated/prisma/enums'
import { authorize, inScope, type Ctx } from '@/lib/authz'
import { Prisma, prisma, type Tx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { addLocalDays, startOfLocalDay, type LocalDate } from '@/lib/time'
import { eventVisibility } from '@/modules/events/visibility'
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
  visibility: 'full' | 'row'
  /** Nombre del cliente: la tarjeta del calendario lo muestra y pone al vendedor a la derecha. */
  label: string
  sellerName: string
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

/** Estados de un evento «vivo» para la captura rápida: los que ya reservan o están en juego (L-0004). */
const LIVE_EVENT_STATUSES = [
  'DRAFT',
  'QUOTED',
  'HOLD',
  'CONFIRMED',
  'COMPLETED',
] as const satisfies readonly EventStatus[]

/** Lo que la consulta de fecha tomada necesita de un cliente de BD: `prisma` o una `tx`. */
type DateTakenDb = Pick<Tx, 'event' | '$queryRaw'>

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
        seller_id: string
        seller_name: string
        venue_id: string
        venue_name: string
        event_date: string
        start: Date
        end: Date
      }[]
    >`
      SELECT o.event_id, e.status::text AS status, c.name AS customer_name,
        e.seller_id, u.name AS seller_name, o.venue_id, v.name AS venue_name,
        e.event_date, lower(o.period) AS start, upper(o.period) AS "end"
      FROM occupancies o
      JOIN events e ON e.id = o.event_id
      JOIN customers c ON c.id = e.customer_id
      JOIN "user" u ON u.id = e.seller_id
      JOIN venues v ON v.id = o.venue_id
      WHERE o.kind = 'EVENT'
        AND o.period && tstzrange(${rangeStart}::timestamptz, ${rangeEnd}::timestamptz, '[)')
        ${venueClause(ctx, venueId)}
      ORDER BY lower(o.period), o.event_id`
    return rows.map((r) => {
      const access = eventVisibility(ctx, { venueId: r.venue_id, sellerId: r.seller_id })
      const visibility: 'full' | 'row' = access === 'full' ? 'full' : 'row'
      return {
        eventId: r.event_id,
        status: r.status,
        visibility,
        label: r.customer_name,
        sellerName: r.seller_name,
        venueName: r.venue_name,
        eventDate: r.event_date,
        dates: localDatesCovered({ start: r.start, end: r.end }, timeZone).filter(
          (d) => d >= from && d < toExclusive,
        ),
      }
    })
  },

  /**
   * Interna (sin `ctx`; el salón ya pasó por `getInScope` o por el alcance del evento): ¿la fecha
   * local `date` ya está tomada en `venueId`? Cuenta (1) los eventos vivos con esa `eventDate`, de
   * cualquier vendedor, (2) los bloqueos administrativos que toquen el día y (3) solo en
   * `FULL_DAY`, las ocupaciones de evento que toquen el día (arrastre de un día vecino, posible solo
   * con ocupaciones guardadas antes de L-0003). No lee citas, no mira pagos y no libera apartados
   * vencidos (CAL-RN-10, CAL-RN-11). El intervalo del día es semiabierto: una ocupación que termina
   * justo a medianoche no toca el día siguiente.
   * `excludeEventId`: el evento que se está editando no cuenta contra sí mismo (L-0005).
   * `db`: leer con la transacción de quien llama (L-0005); por defecto, `prisma`.
   */
  async isVenueDateTaken(p: {
    venueId: string
    date: LocalDate
    occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
    timeZone: string
    excludeEventId?: string
    db?: DateTakenDb
  }): Promise<boolean> {
    const db: DateTakenDb = p.db ?? prisma
    const live = await db.event.findFirst({
      where: {
        venueId: p.venueId,
        eventDate: p.date,
        status: { in: [...LIVE_EVENT_STATUSES] },
        ...(p.excludeEventId ? { id: { not: p.excludeEventId } } : {}),
      },
      select: { id: true },
    })
    if (live) return true
    const [start, end] = isoRange({
      start: startOfLocalDay(p.date, p.timeZone),
      end: startOfLocalDay(addLocalDays(p.date, 1), p.timeZone),
    })
    const onlyBlocks =
      p.occupancyMode === 'FULL_DAY' ? Prisma.empty : Prisma.sql`AND kind = 'ADMIN_BLOCK'`
    const notOwn = p.excludeEventId
      ? Prisma.sql`AND event_id IS DISTINCT FROM ${p.excludeEventId}::text`
      : Prisma.empty
    const rows = await db.$queryRaw<{ one: number }[]>`
      SELECT 1 AS one FROM occupancies
      WHERE venue_id = ${p.venueId} ${onlyBlocks} ${notOwn}
        AND period && tstzrange(${start}::timestamptz, ${end}::timestamptz, '[)')
      LIMIT 1`
    return rows.length > 0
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
