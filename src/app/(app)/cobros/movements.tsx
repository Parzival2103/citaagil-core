import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'
import { can, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { refundAvailable } from '@/modules/payments/domain/balance'
import { monthTotals } from '@/modules/reports/domain/cash'
import { reportsQueries, type CashMovement } from '@/modules/reports/queries'
import { monthRange } from './month'
import { CashSummary } from './cash-summary'
import { MovementsView, type MovementRowView } from './movements-view'
import { reviewerLine } from './reviewer-line'

function canVoidExpenseRow(ctx: Ctx, row: CashMovement): boolean {
  if (row.source !== 'EXPENSE' || row.factStatus !== 'POSTED') return false
  if (row.eventId !== null) return can(ctx, 'expense.venue')
  if (row.venueId === null) return can(ctx, 'expense.general')
  return can(ctx, 'expense.venue') && inScope(ctx, row.venueId)
}

const PATH = '/cobros'

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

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
  const rows = await reportsQueries.movements(
    ctx,
    salon
      ? { from: range.from, to: range.to, venueId: salon }
      : { from: range.from, to: range.to },
  )
  const totals = monthTotals(rows)

  const rowViews = await movementViews(ctx, rows)

  const monthNavClass = buttonVariants({ variant: 'outline', size: 'icon' })
  const monthLink = (targetMes: string) =>
    withQuery(PATH, { mes: targetMes, tab: 'movimientos', salon })

  const monthName = range.label.replace(/\s+\d{4}$/, '')

  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex min-w-0 items-center gap-2">
        <Link
          href={monthLink(range.prev)}
          aria-label={`Mes anterior, ${range.prev}`}
          className={cn(monthNavClass, 'rounded-full')}
        >
          ‹
        </Link>
        <h2 className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center truncate rounded-full bg-background px-4 text-base font-semibold capitalize shadow-sm ring-1 ring-foreground/10">
          {range.label}
        </h2>
        <Link
          href={monthLink(range.next)}
          aria-label={`Mes siguiente, ${range.next}`}
          className={cn(monthNavClass, 'rounded-full')}
        >
          ›
        </Link>
      </div>

      <CashSummary title={`Resumen de ${monthName}`} totals={totals} />

      <MovementsView
        rows={rowViews.rows}
        timeZone={timeZone}
        monthName={monthName}
        customerByEvent={rowViews.customerByEvent}
        showExpensesFilter={showExpensesFilter}
        canReverse={can(ctx, 'payment.reverse')}
        canBackdate={canBackdate}
        today={today}
      />
    </div>
  )
}

export async function movementViews(
  ctx: Ctx,
  rows: CashMovement[],
): Promise<{ rows: MovementRowView[]; customerByEvent: Record<string, string> }> {
  const eventIds = [...new Set(rows.map((r) => r.eventId).filter((id): id is string => id !== null))]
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
      }
    }),
  }
}
