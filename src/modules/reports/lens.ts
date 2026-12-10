import { authorize, type Ctx } from '@/lib/authz'
import { Prisma, prisma } from '@/lib/db'
import type { Cents } from '@/lib/money'
import { areaOn, assertArea, currentPlan } from '@/lib/plan'
import type { LocalDate } from '@/lib/time'
import {
  buildMonthLens,
  COLLECTION_SOURCE_LIST,
  EXPENSE_SOURCE_LIST,
  LENS_EVENT_STATUSES,
  lensTotals,
  type LensBucket,
  type MonthLens,
} from '@/modules/reports/domain/lens'
import {
  HAS_RETENTION,
  localDay,
  mapRow,
  type CashMovement,
  type MovementRow,
} from '@/modules/reports/queries'

export type LensMovement = CashMovement & { eventDate: LocalDate | null; bucket: LensBucket }
export type LensRange = { from: Date; to: Date; venueId?: string }

type LensRow = MovementRow & { event_date: string | null; bucket: string }

/** Alcance de salones con la columna calificada (la consulta une `events`, que también tiene `venue_id`). */
function scopeSql(
  ctx: Ctx,
  column: 'cm.venue_id' | 'e.venue_id',
  venueId: string | undefined,
): Prisma.Sql {
  const col = Prisma.raw(column)
  if (venueId !== undefined && ctx.venueIds !== 'ALL' && !ctx.venueIds.includes(venueId)) {
    return Prisma.sql`AND false`
  }
  const parts: Prisma.Sql[] = []
  if (ctx.venueIds !== 'ALL') {
    parts.push(
      ctx.venueIds.length === 0
        ? Prisma.sql`AND false`
        : Prisma.sql`AND ${col} = ANY(ARRAY[${Prisma.join(ctx.venueIds)}]::text[])`,
    )
  }
  if (venueId !== undefined) parts.push(Prisma.sql`AND ${col} = ${venueId}`)
  return parts.length === 0 ? Prisma.empty : Prisma.join(parts, ' ')
}

async function fetchRows(ctx: Ctx, range: LensRange, withCosts: boolean): Promise<LensMovement[]> {
  const statuses = Prisma.join([...LENS_EVENT_STATUSES])
  const moneySources = Prisma.join([...COLLECTION_SOURCE_LIST])
  const eventSources = Prisma.join(
    withCosts ? [...COLLECTION_SOURCE_LIST, ...EXPENSE_SOURCE_LIST] : [...COLLECTION_SOURCE_LIST],
  )
  const looseBranch = withCosts
    ? Prisma.sql`OR (bucket = 'LOOSE' AND source IN (${Prisma.join([...EXPENSE_SOURCE_LIST])})
         AND effective_at >= ${range.from} AND effective_at < ${range.to})`
    : Prisma.empty
  const rows = await prisma.$queryRaw<LensRow[]>`
    WITH m AS (
      SELECT cm.source, cm.source_id, cm.signed_amount, cm.effective_at, cm.recorded_at, cm.method,
             cm.venue_id, cm.event_id, cm.by_id, cm.category, cm.concept, cm.beneficiary_name,
             cm.fact_status, e.event_date,
             CASE
               WHEN cm.event_id IS NOT NULL
                    AND (e.status::text IN (${statuses}) OR ${HAS_RETENTION})
                    AND e.event_date >= ${localDay(range.from)}
                    AND e.event_date < ${localDay(range.to)}
                 THEN 'EVENT'
               WHEN cm.event_id IS NULL THEN 'LOOSE'
               ELSE 'OTHER'
             END AS bucket
      FROM cash_movements cm
      LEFT JOIN events e ON e.id = cm.event_id
      WHERE true ${scopeSql(ctx, 'cm.venue_id', range.venueId)}
    )
    SELECT source, source_id, signed_amount, effective_at, recorded_at, method, venue_id, event_id,
           by_id, category, concept, beneficiary_name, fact_status, event_date, bucket
    FROM m
    WHERE (bucket = 'EVENT' AND source IN (${eventSources}))
       ${looseBranch}
       OR (bucket = 'OTHER' AND source IN (${moneySources})
           AND effective_at >= ${range.from} AND effective_at < ${range.to})
    ORDER BY effective_at DESC, recorded_at DESC, source_id DESC`
  return rows.map((r) => ({
    ...mapRow(r),
    eventDate: (r.event_date ?? null) as LocalDate | null,
    bucket: r.bucket as LensBucket,
  }))
}

async function fetchCommission(ctx: Ctx, range: LensRange): Promise<Cents> {
  const [row] = await prisma.$queryRaw<{ commission: bigint }[]>`
    SELECT COALESCE(SUM(ce.amount), 0)::bigint AS commission
    FROM commission_entries ce
    JOIN events e ON e.id = ce.event_id
    WHERE ce.kind::text <> 'PAYOUT'
      AND e.status::text <> 'CANCELLED'
      AND e.status::text IN (${Prisma.join([...LENS_EVENT_STATUSES])})
      AND e.event_date >= ${localDay(range.from)}
      AND e.event_date < ${localDay(range.to)}
      ${scopeSql(ctx, 'e.venue_id', range.venueId)}`
  return row?.commission ?? 0n
}

/** Lo retenido de garantías de eventos del mes, cualquiera que sea su estado. */
async function fetchRetained(ctx: Ctx, range: LensRange): Promise<Cents> {
  const [row] = await prisma.$queryRaw<{ retained: bigint }[]>`
    SELECT COALESCE(SUM(s.retained_amount), 0)::bigint AS retained
    FROM damage_guarantee_settlements s
    JOIN damage_guarantees g ON g.id = s.guarantee_id
    JOIN events e ON e.id = g.event_id
    WHERE s.status::text = 'POSTED'
      AND e.event_date >= ${localDay(range.from)}
      AND e.event_date < ${localDay(range.to)}
      ${scopeSql(ctx, 'e.venue_id', range.venueId)}`
  return row?.retained ?? 0n
}

export const lensQueries = {
  /**
   * Resultado del mes por fecha de evento (D-33). `rows` son las filas del mes de eventos y las del
   * dinero de otros meses, de la más reciente a la más antigua. Gastos y comisión solo en Max.
   */
  async month(ctx: Ctx, range: LensRange): Promise<{ lens: MonthLens; rows: LensMovement[] }> {
    assertArea(currentPlan().name, 'cobros')
    authorize(ctx, 'cash.read')
    const withCosts = areaOn(currentPlan().name, 'expenses')
    const [rows, commission, retained] = await Promise.all([
      fetchRows(ctx, range, withCosts),
      withCosts ? fetchCommission(ctx, range) : Promise.resolve(0n),
      fetchRetained(ctx, range),
    ])
    const totals = lensTotals(rows)
    return { lens: buildMonthLens({ totals, commission, retained, withCosts }), rows }
  },
}
