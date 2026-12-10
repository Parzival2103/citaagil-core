import type { EventStatus } from '@/generated/prisma/enums'
import { authorize, type Ctx } from '@/lib/authz'
import { Prisma, prisma } from '@/lib/db'
import type { Cents } from '@/lib/money'
import { assertArea, currentPlan } from '@/lib/plan'
import { addLocalDays, startOfLocalDay, type LocalDate } from '@/lib/time'
import { balanceOf } from '@/modules/payments/domain/balance'
import {
  type CashSource,
  type ExpenseCategory,
  monthTotals as totalsOf,
} from '@/modules/reports/domain/cash'
import { hasLensActivity, LENS_EVENT_STATUSES } from '@/modules/reports/domain/lens'
import { occupancyOf } from '@/modules/reports/domain/occupancy'
import { operatingResult } from '@/modules/reports/domain/sales'
import { dateInWindow, rollingWindow } from '@/modules/reports/domain/window'
import { venuesQueries } from '@/modules/venues/queries'

export type CashMovement = {
  source: CashSource
  sourceId: string
  signedAmount: Cents
  effectiveAt: Date
  recordedAt: Date
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  venueId: string | null
  eventId: string | null
  byId: string
  category: ExpenseCategory | null
  concept: string | null
  beneficiaryName: string | null
  factStatus: string
}

export type MovementRow = {
  source: string
  source_id: string
  signed_amount: bigint
  effective_at: Date
  recorded_at: Date
  method: string
  venue_id: string | null
  event_id: string | null
  by_id: string
  category: string | null
  concept: string | null
  beneficiary_name: string | null
  fact_status: string
}

export function mapRow(r: MovementRow): CashMovement {
  return {
    source: r.source as CashSource,
    sourceId: r.source_id,
    signedAmount: r.signed_amount,
    effectiveAt: r.effective_at,
    recordedAt: r.recorded_at,
    method: r.method as CashMovement['method'],
    venueId: r.venue_id,
    eventId: r.event_id,
    byId: r.by_id,
    category: r.category as ExpenseCategory | null,
    concept: r.concept,
    beneficiaryName: r.beneficiary_name,
    factStatus: r.fact_status,
  }
}

function venueClause(ctx: Ctx): Prisma.Sql {
  if (ctx.venueIds === 'ALL') return Prisma.empty
  if (ctx.venueIds.length === 0) return Prisma.sql`AND false`
  return Prisma.sql`AND venue_id = ANY(ARRAY[${Prisma.join(ctx.venueIds)}]::text[])`
}

/** Filtro de salón de la URL: solo un id en alcance; excluye filas con salón nulo. */
function selectedVenueClause(ctx: Ctx, venueId: string | undefined): Prisma.Sql {
  if (!venueId) return Prisma.empty
  if (ctx.venueIds !== 'ALL' && !ctx.venueIds.includes(venueId)) return Prisma.sql`AND false`
  return Prisma.sql`AND venue_id = ${venueId}`
}

async function fetchMovements(
  ctx: Ctx,
  range: {
    from: Date
    to: Date
    method?: 'CASH' | 'TRANSFER' | 'OTHER'
    source?: CashSource
    venueId?: string
  },
): Promise<CashMovement[]> {
  authorize(ctx, 'cash.read')
  const method = range.method ?? null
  const source = range.source ?? null
  const rows = await prisma.$queryRaw<MovementRow[]>`
    SELECT source, source_id, signed_amount, effective_at, recorded_at, method,
           venue_id, event_id, by_id, category, concept, beneficiary_name, fact_status
    FROM cash_movements
    WHERE effective_at >= ${range.from} AND effective_at < ${range.to}
      AND (${method}::text IS NULL OR method = ${method})
      AND (${source}::text IS NULL OR source = ${source})
      ${venueClause(ctx)}
      ${selectedVenueClause(ctx, range.venueId)}
    ORDER BY effective_at ASC, source_id ASC`
  return rows.map(mapRow)
}

export type ContractedSale = {
  eventId: string
  eventDate: LocalDate
  venueName: string
  customerName: string
  sellerId: string | null
  sellerName: string | null
  contracted: Cents
}

export type OperatingRow = {
  eventId: string
  eventDate: LocalDate
  venueName: string
  customerName: string
  sellerName: string | null
  collected: Cents
  retained: Cents
  expenses: Cents
  commission: Cents
  result: Cents
}

type SalesRange = { from: Date; to: Date; venueId?: string }

type ContractedRow = {
  event_id: string
  event_date: string
  venue_name: string
  customer_name: string
  seller_id: string | null
  seller_name: string | null
  contracted: bigint
}

type OperatingRaw = {
  event_id: string
  event_date: string
  venue_name: string
  customer_name: string
  seller_name: string | null
  collected: bigint
  retained: bigint
  expenses: bigint
  commission: bigint
}

export function localDay(instant: Date): Prisma.Sql {
  return Prisma.sql`to_char(${instant} AT TIME ZONE (SELECT time_zone FROM company WHERE id = 1), 'YYYY-MM-DD')`
}

function confirmedInRange(ctx: Ctx, range: SalesRange): Prisma.Sql {
  return Prisma.sql`
    e.status::text IN ('CONFIRMED', 'COMPLETED')
    AND e.event_date >= ${localDay(range.from)}
    AND e.event_date < ${localDay(range.to)}
    ${venueClause(ctx)}
    ${selectedVenueClause(ctx, range.venueId)}`
}

/**
 * El evento `e` tiene una garantía de daños retenida: cuenta en el resultado aunque su estado no
 * entre (un apartado que después venció).
 */
export const HAS_RETENTION = Prisma.sql`EXISTS (
  SELECT 1 FROM damage_guarantee_settlements s
  JOIN damage_guarantees g ON g.id = s.guarantee_id
  WHERE g.event_id = e.id AND s.status::text = 'POSTED' AND s.retained_amount > 0)`

/**
 * Mismo conjunto de eventos que el resultado del mes (D-33): apartados, confirmados, realizados y
 * cancelados, más los que tienen una garantía retenida.
 */
function lensEventsInRange(ctx: Ctx, range: SalesRange): Prisma.Sql {
  return Prisma.sql`
    (e.status::text IN (${Prisma.join([...LENS_EVENT_STATUSES])}) OR ${HAS_RETENTION})
    AND e.event_date >= ${localDay(range.from)}
    AND e.event_date < ${localDay(range.to)}
    ${venueClause(ctx)}
    ${selectedVenueClause(ctx, range.venueId)}`
}

async function fetchContractedSales(ctx: Ctx, range: SalesRange): Promise<ContractedSale[]> {
  assertArea(currentPlan().name, 'reports')
  authorize(ctx, 'report.read', range.venueId)
  const rows = await prisma.$queryRaw<ContractedRow[]>`
    SELECT e.id AS event_id, e.event_date, v.name AS venue_name, c.name AS customer_name,
           e.seller_id AS seller_id, u.name AS seller_name,
           COALESCE(SUM(l.amount) FILTER (WHERE l.removed_at IS NULL), 0)::bigint AS contracted
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    JOIN customers c ON c.id = e.customer_id
    LEFT JOIN "user" u ON u.id = e.seller_id
    LEFT JOIN event_lines l ON l.event_id = e.id
    WHERE ${confirmedInRange(ctx, range)}
    GROUP BY e.id, e.event_date, v.name, c.name, e.seller_id, u.name
    ORDER BY e.event_date ASC, c.name ASC`
  return rows.map((r) => ({
    eventId: r.event_id,
    eventDate: r.event_date,
    venueName: r.venue_name,
    customerName: r.customer_name,
    sellerId: r.seller_id,
    sellerName: r.seller_name,
    contracted: r.contracted,
  }))
}

async function fetchOperatingResults(ctx: Ctx, range: SalesRange): Promise<OperatingRow[]> {
  assertArea(currentPlan().name, 'reports')
  authorize(ctx, 'report.read', range.venueId)
  const rows = await prisma.$queryRaw<OperatingRaw[]>`
    SELECT e.id AS event_id, e.event_date, v.name AS venue_name, c.name AS customer_name,
           u.name AS seller_name,
           (
             COALESCE((SELECT SUM(p.amount) FROM payments p
                       WHERE p.event_id = e.id AND p.status::text = 'POSTED'), 0)
             - COALESCE((SELECT SUM(f.amount) FROM refunds f
                         WHERE f.event_id = e.id AND f.status::text = 'POSTED'), 0)
           )::bigint AS collected,
           COALESCE((SELECT SUM(s.retained_amount) FROM damage_guarantee_settlements s
                     JOIN damage_guarantees g ON g.id = s.guarantee_id
                     WHERE g.event_id = e.id AND s.status::text = 'POSTED'), 0)::bigint AS retained,
           COALESCE((SELECT SUM(x.amount) FROM expenses x
                     WHERE x.event_id = e.id AND x.status::text = 'POSTED'), 0)::bigint AS expenses,
           COALESCE((SELECT SUM(ce.amount) FROM commission_entries ce
                     WHERE ce.event_id = e.id AND ce.kind::text <> 'PAYOUT'
                       AND e.status::text <> 'CANCELLED'), 0)::bigint AS commission
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    JOIN customers c ON c.id = e.customer_id
    LEFT JOIN "user" u ON u.id = e.seller_id
    WHERE ${lensEventsInRange(ctx, range)}
    ORDER BY e.event_date ASC, c.name ASC`
  return rows
    .map((r) => ({
      eventId: r.event_id,
      eventDate: r.event_date,
      venueName: r.venue_name,
      customerName: r.customer_name,
      sellerName: r.seller_name,
      collected: r.collected,
      retained: r.retained,
      expenses: r.expenses,
      commission: r.commission,
      result: operatingResult({
        collected: r.collected,
        retained: r.retained,
        expenses: r.expenses,
        commission: r.commission,
      }),
    }))
    .filter((row) => hasLensActivity(row))
}

export type PendingEvent = {
  eventId: string
  eventDate: LocalDate
  venueName: string
  customerName: string
  status: 'HOLD' | 'CONFIRMED'
  pending: Cents
  withinSeven: boolean
}

type PendingRaw = {
  event_id: string
  event_date: string
  venue_name: string
  customer_name: string
  status: string
  contracted: bigint
  collected: bigint
}

async function fetchPendingCollection(
  ctx: Ctx,
  input: { today: LocalDate; timeZone: string; venueId?: string },
): Promise<{ seven: Cents; thirty: Cents; rows: PendingEvent[] }> {
  assertArea(currentPlan().name, 'reports')
  authorize(ctx, 'report.read', input.venueId)
  const span = rollingWindow(input.today, 30)
  const week = rollingWindow(input.today, 7)
  const rows = await prisma.$queryRaw<PendingRaw[]>`
    SELECT e.id AS event_id, e.event_date, v.name AS venue_name, c.name AS customer_name,
           e.status::text AS status,
           COALESCE(SUM(l.amount) FILTER (WHERE l.removed_at IS NULL), 0)::bigint AS contracted,
           (
             COALESCE((SELECT SUM(p.amount) FROM payments p
                       WHERE p.event_id = e.id AND p.status::text = 'POSTED'), 0)
             - COALESCE((SELECT SUM(f.amount) FROM refunds f
                         WHERE f.event_id = e.id AND f.status::text = 'POSTED'), 0)
           )::bigint AS collected
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    JOIN customers c ON c.id = e.customer_id
    LEFT JOIN event_lines l ON l.event_id = e.id
    WHERE e.status::text IN ('HOLD', 'CONFIRMED')
      AND e.event_date >= ${span.from}
      AND e.event_date <= ${span.to}
      ${venueClause(ctx)}
      ${selectedVenueClause(ctx, input.venueId)}
    GROUP BY e.id, e.event_date, v.name, c.name, e.status
    ORDER BY e.event_date ASC, c.name ASC`
  let seven = 0n
  let thirty = 0n
  const visible: PendingEvent[] = []
  for (const row of rows) {
    if (row.status !== 'HOLD' && row.status !== 'CONFIRMED') continue
    const status: EventStatus = row.status
    const pending = balanceOf({
      status,
      cancellationChargeAmount: null,
      contracted: row.contracted,
      collected: row.collected,
    }).pending
    thirty += pending
    const withinSeven = dateInWindow(row.event_date, week)
    if (withinSeven) seven += pending
    if (pending > 0n) {
      visible.push({
        eventId: row.event_id,
        eventDate: row.event_date,
        venueName: row.venue_name,
        customerName: row.customer_name,
        status,
        pending,
        withinSeven,
      })
    }
  }
  return { seven, thirty, rows: visible }
}

function datesOfMonth(month: string): LocalDate[] {
  const from = `${month}-01`
  const dates: LocalDate[] = []
  for (let i = 0; i < 31; i++) {
    const date = addLocalDays(from, i)
    if (date.slice(0, 7) !== month) break
    dates.push(date)
  }
  return dates
}

type OccupancyCount = { sold: number; blocked: number }

async function countSellable(
  venueId: string,
  month: string,
  timeZone: string,
): Promise<{ soldDates: number; sellableDates: number }> {
  const dates = datesOfMonth(month)
  const from = dates[0]!
  const toExclusive = addLocalDays(dates[dates.length - 1]!, 1)
  const ranges = Prisma.join(
    dates.map((date) => {
      const start = startOfLocalDay(date, timeZone).toISOString()
      const end = startOfLocalDay(addLocalDays(date, 1), timeZone).toISOString()
      return Prisma.sql`(${start}::timestamptz, ${end}::timestamptz)`
    }),
  )
  const rows = await prisma.$queryRaw<OccupancyCount[]>`
    WITH days(start_at, end_at) AS (VALUES ${ranges})
    SELECT
      (
        SELECT COUNT(DISTINCT e.event_date)::int
        FROM events e
        WHERE e.venue_id = ${venueId}
          AND e.status::text IN ('CONFIRMED', 'COMPLETED')
          AND e.event_date >= ${from}
          AND e.event_date < ${toExclusive}
      ) AS sold,
      (
        SELECT COUNT(*)::int
        FROM days d
        WHERE EXISTS (
          SELECT 1 FROM occupancies o
          WHERE o.venue_id = ${venueId}
            AND o.kind = 'ADMIN_BLOCK'
            AND o.period @> tstzrange(d.start_at, d.end_at, '[)')
        )
      ) AS blocked`
  const sold = Number(rows[0]?.sold ?? 0)
  const blocked = Number(rows[0]?.blocked ?? 0)
  return { soldDates: sold, sellableDates: dates.length - blocked }
}

async function fetchOccupancy(
  ctx: Ctx,
  input: { month: string; timeZone: string; venueId?: string },
): Promise<ReturnType<typeof occupancyOf>[]> {
  assertArea(currentPlan().name, 'reports')
  if (input.venueId) authorize(ctx, 'report.read', input.venueId)
  else authorize(ctx, 'report.read')
  const venues = await venuesQueries.listForCtx(ctx)
  const selected = input.venueId ? venues.filter((venue) => venue.id === input.venueId) : venues
  const rows: ReturnType<typeof occupancyOf>[] = []
  for (const venue of selected) {
    const counts =
      venue.occupancyMode === 'SHIFTS'
        ? { soldDates: 0, sellableDates: 0 }
        : await countSellable(venue.id, input.month, input.timeZone)
    rows.push(
      occupancyOf({
        venueName: venue.name,
        mode: venue.occupancyMode,
        soldDates: counts.soldDates,
        sellableDates: counts.sellableDates,
      }),
    )
  }
  return rows
}

export const reportsQueries = {
  movements: fetchMovements,
  contractedSales: fetchContractedSales,
  operatingResults: fetchOperatingResults,
  pendingCollection: fetchPendingCollection,
  occupancy: fetchOccupancy,

  daily(ctx: Ctx, day: { from: Date; to: Date; venueId?: string }): Promise<CashMovement[]> {
    return fetchMovements(ctx, day)
  },

  async monthTotals(
    ctx: Ctx,
    range: { from: Date; to: Date; venueId?: string },
  ): Promise<ReturnType<typeof totalsOf>> {
    return totalsOf(await fetchMovements(ctx, range))
  },
}
