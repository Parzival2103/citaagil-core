import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'
import { formatShortDate } from '@/lib/calendar-format'
import type { Ctx } from '@/lib/authz'
import { formatMoney } from '@/lib/money'
import {
  addLocalDays,
  instantToLocal,
  isValidLocalDate,
  startOfLocalDay,
  type LocalDate,
} from '@/lib/time'
import { monthTotals } from '@/modules/reports/domain/cash'
import { reportsQueries } from '@/modules/reports/queries'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { ExpenseSheet } from './expense-sheet'

const PATH = '/cobros'

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

function formatDayLabel(date: LocalDate): string {
  return `${formatShortDate(date)} ${date.slice(0, 4)}`
}

export function dayBounds(
  dia: string | undefined,
  timeZone: string,
  now: Date,
): { from: Date; to: Date; label: string } {
  const fallback = instantToLocal(now, timeZone).date
  const resolved = dia && isValidLocalDate(dia) ? dia : fallback
  return {
    from: startOfLocalDay(resolved, timeZone),
    to: startOfLocalDay(addLocalDays(resolved, 1), timeZone),
    label: formatDayLabel(resolved),
  }
}

function resolvedDay(dia: string | undefined, timeZone: string, now: Date): LocalDate {
  const fallback = instantToLocal(now, timeZone).date
  return dia && isValidLocalDate(dia) ? dia : fallback
}

export async function CobrosDayPanel({
  ctx,
  dia,
  timeZone,
  salon,
  venues,
  showExpenseRegister,
  allowGeneralDestination,
  canBackdate,
  today,
}: {
  ctx: Ctx
  dia: string | undefined
  timeZone: string
  salon: string | undefined
  venues: readonly { id: string; name: string }[]
  showExpenseRegister: boolean
  allowGeneralDestination: boolean
  canBackdate: boolean
  today: string
}) {
  const now = new Date()
  const bounds = dayBounds(dia, timeZone, now)
  const date = resolvedDay(dia, timeZone, now)
  const rows = await reportsQueries.daily(
    ctx,
    salon
      ? { from: bounds.from, to: bounds.to, venueId: salon }
      : { from: bounds.from, to: bounds.to },
  )
  const totals = monthTotals(rows)

  const dayNavClass = buttonVariants({ variant: 'outline', size: 'icon' })
  const dayLink = (target: LocalDate) =>
    withQuery(PATH, { tab: 'dia', dia: target, salon })

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Link
            href={dayLink(addLocalDays(date, -1))}
            aria-label={`Día anterior, ${addLocalDays(date, -1)}`}
            className={cn(dayNavClass, 'rounded-full')}
          >
            ‹
          </Link>
          <h2 className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center truncate rounded-full bg-background px-4 text-base font-semibold shadow-sm ring-1 ring-foreground/10 sm:flex-none">
            {bounds.label}
          </h2>
          <Link
            href={dayLink(addLocalDays(date, 1))}
            aria-label={`Día siguiente, ${addLocalDays(date, 1)}`}
            className={cn(dayNavClass, 'rounded-full')}
          >
            ›
          </Link>
        </div>
        {showExpenseRegister ? (
          <ExpenseSheet
            venues={venues}
            allowGeneral={allowGeneralDestination}
            canBackdate={canBackdate}
            today={today}
          />
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="text-muted-foreground">Sin movimientos este día.</p>
      ) : (
        <div className="grid gap-3">
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[20rem] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="px-3 py-2 font-medium"> </th>
                  <th className="px-3 py-2 font-medium text-right">Entró</th>
                  <th className="px-3 py-2 font-medium text-right">Salió</th>
                  <th className="px-3 py-2 font-medium text-right">Neto</th>
                </tr>
              </thead>
              <tbody>
                {(['CASH', 'TRANSFER', 'OTHER'] as const).map((method) => {
                  const row = totals.byMethod[method]
                  return (
                    <tr key={method} className="border-b border-border last:border-0">
                      <td className="px-3 py-2 font-medium">{PAYMENT_METHOD_LABEL[method]}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(row.inflows)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatMoney(row.outflows)}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {formatMoney(row.net)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="text-sm font-medium">
            En efectivo debería haber {formatMoney(totals.byMethod.CASH.net)}
          </p>
        </div>
      )}
    </div>
  )
}
