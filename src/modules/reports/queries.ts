import { authorize, type Ctx } from '@/lib/authz'
import { Prisma, prisma } from '@/lib/db'
import type { Cents } from '@/lib/money'
import {
  type CashSource,
  type ExpenseCategory,
  monthTotals as totalsOf,
} from '@/modules/reports/domain/cash'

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

export const reportsQueries = {
  movements: fetchMovements,

  daily(
    ctx: Ctx,
    day: { from: Date; to: Date; venueId?: string },
  ): Promise<CashMovement[]> {
    return fetchMovements(ctx, day)
  },

  async monthTotals(
    ctx: Ctx,
    range: { from: Date; to: Date },
  ): Promise<ReturnType<typeof totalsOf>> {
    return totalsOf(await fetchMovements(ctx, range))
  },
}
