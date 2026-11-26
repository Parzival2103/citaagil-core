import { can, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { refundAvailable } from '@/modules/payments/domain/balance'
import { lensQueries } from '@/modules/reports/lens'
import type { CashMovement } from '@/modules/reports/queries'
import { MonthSwitch } from '@/components/month-switch'
import { monthRange } from './month'
import { MonthSummary } from './month-summary'
import { MovementsView } from './movements-view'
import type { MovementRowView } from './movement-card'
import { reviewerLine } from './reviewer-line'

function canVoidExpenseRow(ctx: Ctx, row: CashMovement): boolean {
  if (row.source !== 'EXPENSE' || row.factStatus !== 'POSTED') return false
  if (row.eventId !== null) return can(ctx, 'expense.venue')
  if (row.venueId === null) return can(ctx, 'expense.general')
  return can(ctx, 'expense.venue') && inScope(ctx, row.venueId)
}

const PATH = '/cobros'

export async function CobrosMovements({
  ctx,
  mes,
  timeZone,
  salon,
  showExpensesFilter,
  canBackdate,
  today,
}: {
  ctx: Ctx
  mes: string | undefined
  timeZone: string
  salon: string | undefined
  showExpensesFilter: boolean
  canBackdate: boolean
  today: string
}) {
  const now = new Date()
  const range = monthRange(mes, timeZone, now)
  const { lens, rows } = await lensQueries.month(
    ctx,
    salon ? { from: range.from, to: range.to, venueId: salon } : { from: range.from, to: range.to },
  )
  const rowViews = await movementViews(ctx, rows)
  const monthName = range.label.replace(/\s+\d{4}$/, '')
  const prevParams = new URLSearchParams({ tab: 'movimientos', mes: range.prev })
  if (salon) prevParams.set('salon', salon)

  return (
    <div className="grid min-w-0 gap-4">
      <MonthSwitch
        base={PATH}
        params={{ tab: 'movimientos', ...(salon ? { salon } : {}) }}
        today={today}
        selected={`${range.current}-01`}
        monthParam="month"
      />

      <MonthSummary title={`Resumen de ${monthName}`} lens={lens} />

      <MovementsView
        rows={rowViews.rows}
        timeZone={timeZone}
        monthName={monthName}
        customerByEvent={rowViews.customerByEvent}
        showExpensesFilter={showExpensesFilter}
        canReverse={can(ctx, 'payment.reverse')}
        canBackdate={canBackdate}
        today={today}
        mode="month"
        otherMonthsTotal={lens.otherMonths.toString()}
        emptyAction={{ href: `${PATH}?${prevParams.toString()}`, label: 'Ver mes anterior' }}
      />
    </div>
  )
}

export async function movementViews(
  ctx: Ctx,
  rows: (CashMovement & { eventDate?: string | null; bucket?: 'EVENT' | 'LOOSE' | 'OTHER' })[],
): Promise<{ rows: MovementRowView[]; customerByEvent: Record<string, string> }> {
  const eventIds = [
    ...new Set(rows.map((r) => r.eventId).filter((id): id is string => id !== null)),
  ]
  const events =
    eventIds.length > 0
      ? await prisma.event.findMany({
          where: { id: { in: eventIds }, ...scopeFilter(ctx) },
          select: { id: true, customer: { select: { name: true } } },
        })
      : []
  const customerByEvent = Object.fromEntries(events.map((e) => [e.id, e.customer.name]))

  const byIds = [...new Set(rows.map((r) => r.byId))]
  const users =
    byIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: byIds } },
          select: { id: true, name: true },
        })
      : []
  const nameByUserId = Object.fromEntries(users.map((u) => [u.id, u.name]))

  const paymentIds = rows
    .filter((r) => r.source === 'PAYMENT' && r.factStatus === 'POSTED')
    .map((r) => r.sourceId)
  const payments =
    paymentIds.length > 0
      ? await prisma.payment.findMany({
          where: { id: { in: paymentIds } },
          select: {
            id: true,
            amount: true,
            status: true,
            refunds: { select: { amount: true, status: true } },
            review: { select: { decision: true, by: { select: { name: true } } } },
          },
        })
      : []
  const paymentById = Object.fromEntries(
    payments.map((p) => [
      p.id,
      {
        amount: p.amount.toString(),
        available: refundAvailable(p, p.refunds).toString(),
        reviewLine: reviewerLine(p.review?.decision ?? null, p.review?.by.name ?? null),
      },
    ]),
  )

  // La nota vive en `expenses`, no en la vista `cash_movements`. Solo se pide para los gastos
  // que ya llegaron en `rows` (mismo alcance que el concepto), nunca por id arbitrario.
  const expenseIds = rows.filter((r) => r.source === 'EXPENSE').map((r) => r.sourceId)
  const expenseNotes =
    expenseIds.length > 0
      ? await prisma.expense.findMany({
          where: { id: { in: expenseIds } },
          select: { id: true, note: true },
        })
      : []
  const noteByExpenseId = Object.fromEntries(expenseNotes.map((e) => [e.id, e.note]))

  return {
    customerByEvent,
    rows: rows.map((row) => {
      const payment = row.source === 'PAYMENT' ? paymentById[row.sourceId] : undefined
      return {
        source: row.source,
        sourceId: row.sourceId,
        signedAmount: row.signedAmount.toString(),
        effectiveAt: row.effectiveAt.toISOString(),
        recordedAt: row.recordedAt.toISOString(),
        method: row.method,
        eventId: row.eventId,
        category: row.category,
        concept: row.concept,
        note: row.source === 'EXPENSE' ? (noteByExpenseId[row.sourceId] ?? null) : null,
        beneficiaryName: row.beneficiaryName,
        factStatus: row.factStatus,
        registeredByName: nameByUserId[row.byId] ?? null,
        paymentAmount: payment?.amount ?? null,
        paymentAvailable: payment?.available ?? null,
        reviewLine: payment?.reviewLine ?? null,
        canVoidExpense: canVoidExpenseRow(ctx, row),
        eventDate: row.eventDate ?? null,
        bucket: row.bucket ?? null,
      }
    }),
  }
}
