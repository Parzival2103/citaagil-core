import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'
import { formatLongDate } from '@/lib/calendar-format'
import { can, type Ctx } from '@/lib/authz'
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
import { CashSummary } from './cash-summary'
import { ExpenseSheet } from './expense-sheet'
import { movementViews } from './movements'
import { MovementsView } from './movements-view'

const PATH = '/cobros'

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

function formatDayLabel(date: LocalDate): string {
  const label = formatLongDate(date)
  return label.charAt(0).toUpperCase() + label.slice(1)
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
  showExpensesFilter,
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
  showExpensesFilter: boolean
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
  const loaded = await movementViews(ctx, rows)

  const dayNavClass = buttonVariants({ variant: 'outline', size: 'icon' })
  const todayClass = cn(
    buttonVariants({ variant: 'outline' }),
    'shrink-0 border-transparent bg-primary/10 font-semibold text-primary-on-page hover:bg-primary/15',
  )
  const dayLink = (target: LocalDate) =>
    withQuery(PATH, { tab: 'dia', dia: target, salon })
  const todayDate = today as LocalDate
  const beforeToday = date < todayDate
  const afterToday = date > todayDate
  const todayLink = (
    <Link href={dayLink(todayDate)} className={todayClass}>
      Hoy
    </Link>
  )

  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {afterToday ? (
            todayLink
          ) : (
            <Link
              href={dayLink(addLocalDays(date, -1))}
              aria-label={`Día anterior, ${addLocalDays(date, -1)}`}
              className={cn(dayNavClass, 'rounded-full')}
            >
              ‹
            </Link>
          )}
          <h2 className="inline-flex min-h-11 min-w-0 flex-1 items-center justify-center truncate rounded-full bg-background px-4 text-base font-semibold shadow-sm ring-1 ring-foreground/10 sm:flex-none">
            {bounds.label}
          </h2>
          {beforeToday ? (
            todayLink
          ) : (
            <Link
              href={dayLink(addLocalDays(date, 1))}
              aria-label={`Día siguiente, ${addLocalDays(date, 1)}`}
              className={cn(dayNavClass, 'rounded-full')}
            >
              ›
            </Link>
          )}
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

      <CashSummary
        title="Resumen del día"
        totals={totals}
        {...(rows.length > 0
          ? { footnote: `En efectivo debería haber ${formatMoney(totals.byMethod.CASH.net)}` }
          : {})}
      />
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Sin movimientos este día.</p>
      ) : (
        <MovementsView
          rows={loaded.rows}
          timeZone={timeZone}
          monthName={bounds.label}
          customerByEvent={loaded.customerByEvent}
          showExpensesFilter={showExpensesFilter}
          canReverse={can(ctx, 'payment.reverse')}
          canBackdate={canBackdate}
          today={today}
        />
      )}
    </div>
  )
}
