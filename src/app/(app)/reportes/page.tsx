import { notFound } from 'next/navigation'
import { resolveVenue } from '@/app/(app)/(v0)/inicio/home-kpis'
import { monthRange } from '@/app/(app)/cobros/month'
import { Page } from '@/components/layout/page'
import { MonthSwitch } from '@/components/month-switch'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { addLocalDays, instantToLocal } from '@/lib/time'
import { EMPTY_COPY } from '@/modules/reports/domain/copy'
import { contractedTotal } from '@/modules/reports/domain/sales'
import { lensQueries } from '@/modules/reports/lens'
import { reportsQueries } from '@/modules/reports/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import {
  FlowBlock,
  NetBlock,
  OccupancyBlock,
  OperatingBlock,
  PendingBlock,
  SalesBlock,
  SellersBlock,
  SummaryStrip,
  changeLabel,
} from './report-blocks'

export const instant = false

export const metadata = { title: 'Reportes' }

const PATH = '/reportes'

export default async function ReportesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireCtx()
  if (!areaOn(currentPlan().name, 'reports') || !can(ctx, 'report.read')) notFound()
  const q = await searchParams
  const mes = typeof q.mes === 'string' ? q.mes : undefined
  const [company, venues] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
  ])
  if (venues.length === 0) {
    return (
      <Page>
        <PageHeader title="Reportes" />
        <EmptyState title={EMPTY_COPY.sinSalones} />
      </Page>
    )
  }

  const venue = resolveVenue(typeof q.salon === 'string' ? q.salon : undefined, venues)
  const salon = venue === 'todos' ? undefined : venue
  const now = new Date()
  const range = monthRange(mes, company.timeZone, now)
  const today = instantToLocal(now, company.timeZone).date
  const toDate = addLocalDays(`${range.next}-01`, -1)
  const fromDate = `${toDate.slice(0, 7)}-01`
  const dates = { from: fromDate, to: toDate }
  const queryRange = salon
    ? { from: range.from, to: range.to, venueId: salon }
    : { from: range.from, to: range.to }

  const prev = monthRange(range.prev, company.timeZone, now)
  const prevQuery = salon
    ? { from: prev.from, to: prev.to, venueId: salon }
    : { from: prev.from, to: prev.to }
  const [
    totals,
    sales,
    operating,
    lensMonth,
    pending,
    occupancy,
    prevTotals,
    prevSales,
    prevOperating,
  ] = await Promise.all([
    reportsQueries.monthTotals(ctx, queryRange),
    reportsQueries.contractedSales(ctx, queryRange),
    reportsQueries.operatingResults(ctx, queryRange),
    lensQueries.month(ctx, queryRange),
    reportsQueries.pendingCollection(ctx, {
      today,
      timeZone: company.timeZone,
      ...(salon ? { venueId: salon } : {}),
    }),
    reportsQueries.occupancy(ctx, {
      month: fromDate.slice(0, 7),
      timeZone: company.timeZone,
      ...(salon ? { venueId: salon } : {}),
    }),
    reportsQueries.monthTotals(ctx, prevQuery),
    reportsQueries.contractedSales(ctx, prevQuery),
    reportsQueries.operatingResults(ctx, prevQuery),
  ])

  const operatingSum = operating.reduce((total, row) => total + row.result, 0n)
  const prevOperatingSum = prevOperating.reduce((total, row) => total + row.result, 0n)
  const salesSum = contractedTotal(sales)
  const prevSalesSum = contractedTotal(prevSales)
  const previousMonth = prev.label.replace(/\s+\d{4}$/, '').toLocaleLowerCase('es')

  return (
    <Page>
      <PageHeader title="Reportes" description="Resumen de la actividad de tu negocio por mes." />
      <MonthSwitch
        base={PATH}
        params={salon ? { salon } : {}}
        today={today}
        selected={`${range.current}-01`}
        monthParam="month"
        className="mb-4"
      />
      <div className="grid gap-4">
        <SummaryStrip
          net={totals.net}
          sales={salesSum}
          operating={operatingSum}
          netChange={changeLabel(totals.net, prevTotals.net)}
          salesChange={changeLabel(salesSum, prevSalesSum)}
          operatingChange={changeLabel(operatingSum, prevOperatingSum)}
          previousMonth={previousMonth}
          {...(totals.inflows === 0n && totals.outflows === 0n
            ? { netHint: EMPTY_COPY.resumenFlujo }
            : {})}
          {...(sales.length === 0 ? { salesHint: EMPTY_COPY.resumenVenta } : {})}
          {...(operating.length === 0 ? { operatingHint: EMPTY_COPY.resumenResultado } : {})}
        />
        <FlowBlock totals={totals} dates={dates} venueId={venue} />
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <SalesBlock sales={sales} dates={dates} venueId={venue} />
          <SellersBlock sales={sales} dates={dates} venueId={venue} />
          <OccupancyBlock rows={occupancy} dates={dates} venueId={venue} />
          <PendingBlock pending={pending} dates={dates} venueId={venue} />
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <NetBlock net={totals.net} dates={dates} venueId={venue} />
          <OperatingBlock rows={operating} lens={lensMonth.lens} dates={dates} venueId={venue} />
        </div>
      </div>
    </Page>
  )
}
