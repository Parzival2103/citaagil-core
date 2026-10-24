import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'
import { scopeFilter, type Ctx } from '@/lib/authz'
import { formatLongDate } from '@/lib/calendar-format'
import { prisma } from '@/lib/db'
import { formatMoney } from '@/lib/money'
import { instantToLocal } from '@/lib/time'
import { movementLabel, monthTotals } from '@/modules/reports/domain/cash'
import { reportsQueries } from '@/modules/reports/queries'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { monthRange } from './month'

const PATH = '/cobros'

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

function formatSignedAmount(cents: bigint): string {
  const sign = cents >= 0n ? '+' : '−'
  const abs = cents < 0n ? -cents : cents
  return `${sign}${formatMoney(abs)}`
}

export async function CobrosMovements({
  ctx,
  mes,
  timeZone,
  salon,
}: {
  ctx: Ctx
  mes: string | undefined
  timeZone: string
  salon: string | undefined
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
  const customerByEvent = new Map(events.map((e) => [e.id, e.customer.name]))

  const byDay = new Map<string, typeof rows>()
  for (const row of rows) {
    const day = instantToLocal(row.effectiveAt, timeZone).date
    const bucket = byDay.get(day)
    if (bucket) bucket.push(row)
    else byDay.set(day, [row])
  }
  const days = [...byDay.keys()].sort()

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

      {rows.length === 0 ? (
        <p className="text-muted-foreground">Sin movimientos en {monthName}.</p>
      ) : (
        <div className="grid gap-6">
          {days.map((day) => (
            <section key={day}>
              <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{formatLongDate(day)}</h3>
              <ul className="grid gap-2">
                {byDay.get(day)!.map((row) => {
                  const effectiveDay = instantToLocal(row.effectiveAt, timeZone).date
                  const recordedDay = instantToLocal(row.recordedAt, timeZone).date
                  const detail =
                    row.concept ??
                    (row.eventId ? customerByEvent.get(row.eventId) : null) ??
                    ''
                  return (
                    <li
                      key={`${row.source}-${row.sourceId}`}
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-md border border-border px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">
                          {movementLabel({
                            source: row.source,
                            category: row.category,
                            beneficiaryName: row.beneficiaryName,
                          })}
                        </p>
                        {detail ? <p className="truncate text-sm text-muted-foreground">{detail}</p> : null}
                        {recordedDay !== effectiveDay ? (
                          <p className="text-xs text-muted-foreground">
                            Capturado el {formatLongDate(recordedDay)}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-right text-sm">
                        <p className="text-muted-foreground">{PAYMENT_METHOD_LABEL[row.method]}</p>
                        <p className="font-semibold tabular-nums">{formatSignedAmount(row.signedAmount)}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
