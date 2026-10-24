import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'
import { can, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { formatMoney } from '@/lib/money'
import { refundAvailable } from '@/modules/payments/domain/balance'
import { monthTotals } from '@/modules/reports/domain/cash'
import { reportsQueries, type CashMovement } from '@/modules/reports/queries'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { monthRange } from './month'
import { MovementsView } from './movements-view'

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
          },
        })
      : []
  const paymentById = Object.fromEntries(
    payments.map((p) => [
      p.id,
      {
        amount: p.amount.toString(),
        available: refundAvailable(p, p.refunds).toString(),
      },
    ]),
  )

  const rowViews = rows.map((row) => {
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
      beneficiaryName: row.beneficiaryName,
      factStatus: row.factStatus,
      registeredByName: nameByUserId[row.byId] ?? null,
      paymentAmount: payment?.amount ?? null,
      paymentAvailable: payment?.available ?? null,
      canVoidExpense: canVoidExpenseRow(ctx, row),
    }
  })

  const monthNavClass = buttonVariants({ variant: 'outline', size: 'icon' })
  const monthLink = (targetMes: string) =>
    withQuery(PATH, { mes: targetMes, tab: 'movimientos', salon })

  const monthName = range.label.replace(/\s+\d{4}$/, '')

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-2">
        <Link
          href={monthLink(range.prev)}
          aria-label={`Mes anterior, ${range.prev}`}
          className={cn(monthNavClass, 'rounded-full')}
        >
          ‹
        </Link>
        <h2 className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center truncate rounded-full bg-background px-4 text-base font-semibold shadow-sm ring-1 ring-foreground/10 sm:flex-none">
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

      <div className="grid gap-3 rounded-lg border border-border p-4">
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          <div>
            <p className="text-muted-foreground">Entradas</p>
            <p className="font-semibold tabular-nums">{formatMoney(totals.inflows)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Salidas</p>
            <p className="font-semibold tabular-nums">{formatMoney(totals.outflows)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Neto</p>
            <p className="font-semibold tabular-nums">{formatMoney(totals.net)}</p>
          </div>
        </div>
        <ul className="grid gap-1 text-sm text-muted-foreground">
          {(['CASH', 'TRANSFER', 'OTHER'] as const).map((method) => (
            <li key={method} className="flex justify-between gap-2">
              <span>{PAYMENT_METHOD_LABEL[method]}</span>
              <span className="tabular-nums text-foreground">{formatMoney(totals.byMethod[method].net)}</span>
            </li>
          ))}
        </ul>
      </div>

      <MovementsView
        rows={rowViews}
        timeZone={timeZone}
        monthName={monthName}
        customerByEvent={customerByEvent}
        showExpensesFilter={showExpensesFilter}
        canReverse={can(ctx, 'payment.reverse')}
        canBackdate={canBackdate}
        today={today}
      />
    </div>
  )
}
