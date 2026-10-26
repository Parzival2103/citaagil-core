import type { EventStatus } from '@/generated/prisma/enums'
import { authorize, type Ctx } from '@/lib/authz'
import { Prisma, prisma } from '@/lib/db'
import type { Cents } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { balanceOf } from '@/modules/payments/domain/balance'
import {
  type CashSource,
  type ExpenseCategory,
  monthTotals as totalsOf,
} from '@/modules/reports/domain/cash'
import { operatingResult } from '@/modules/reports/domain/sales'
import { dateInWindow, rollingWindow } from '@/modules/reports/domain/window'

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

type MovementRow = {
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

function mapRow(r: MovementRow): CashMovement {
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
  expenses: bigint
  commission: bigint
}

function localDay(instant: Date): Prisma.Sql {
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

async function fetchContractedSales(ctx: Ctx, range: SalesRange): Promise<ContractedSale[]> {
  authorize(ctx, 'report.read', range.venueId)
  const rows = await prisma.$queryRaw<ContractedRow[]>`
    SELECT e.id AS event_id, e.event_date, v.name AS venue_name, c.name AS customer_name,
           u.name AS seller_name,
           COALESCE(SUM(l.amount) FILTER (WHERE l.removed_at IS NULL), 0)::bigint AS contracted
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    JOIN customers c ON c.id = e.customer_id
    LEFT JOIN "user" u ON u.id = e.seller_id
    LEFT JOIN event_lines l ON l.event_id = e.id
    WHERE ${confirmedInRange(ctx, range)}
    GROUP BY e.id, e.event_date, v.name, c.name, u.name
    ORDER BY e.event_date ASC, c.name ASC`
  return rows.map((r) => ({
    eventId: r.event_id,
    eventDate: r.event_date,
    venueName: r.venue_name,
    customerName: r.customer_name,
    sellerName: r.seller_name,
    contracted: r.contracted,
  }))
}

async function fetchOperatingResults(ctx: Ctx, range: SalesRange): Promise<OperatingRow[]> {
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
           COALESCE((SELECT SUM(x.amount) FROM expenses x
                     WHERE x.event_id = e.id AND x.status::text = 'POSTED'), 0)::bigint AS expenses,
           COALESCE((SELECT SUM(ce.amount) FROM commission_entries ce
                     WHERE ce.event_id = e.id AND ce.kind::text <> 'PAYOUT'), 0)::bigint AS commission
    FROM events e
    JOIN venues v ON v.id = e.venue_id
    JOIN customers c ON c.id = e.customer_id
    LEFT JOIN "user" u ON u.id = e.seller_id
    WHERE ${confirmedInRange(ctx, range)}
    ORDER BY e.event_date ASC, c.name ASC`
  return rows.map((r) => ({
    eventId: r.event_id,
    eventDate: r.event_date,
    venueName: r.venue_name,
    customerName: r.customer_name,
    sellerName: r.seller_name,
    collected: r.collected,
    expenses: r.expenses,
    commission: r.commission,
    result: operatingResult({
      collected: r.collected,
      expenses: r.expenses,
      commission: r.commission,
    }),
  }))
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

export const reportsQueries = {
  movements: fetchMovements,
  contractedSales: fetchContractedSales,
  operatingResults: fetchOperatingResults,
  pendingCollection: fetchPendingCollection,

  daily(ctx: Ctx, day: { from: Date; to: Date; venueId?: string }): Promise<CashMovement[]> {
    return fetchMovements(ctx, day)
  },

  async monthTotals(
    ctx: Ctx,
    range: { from: Date; to: Date },
  ): Promise<ReturnType<typeof totalsOf>> {
    return totalsOf(await fetchMovements(ctx, range))
  },
}
