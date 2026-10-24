import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'
import { scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { formatMoney } from '@/lib/money'
import { monthTotals } from '@/modules/reports/domain/cash'
import { reportsQueries } from '@/modules/reports/queries'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { monthRange } from './month'
import { MovementsView } from './movements-view'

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
}: {
  ctx: Ctx
  mes: string | undefined
  timeZone: string
  salon: string | undefined
  showExpensesFilter: boolean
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
  const rowViews = rows.map((row) => ({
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
  }))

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
      />
    </div>
  )
}
