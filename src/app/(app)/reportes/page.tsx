import Link from 'next/link'
import { notFound } from 'next/navigation'
import { resolveVenue } from '@/app/(app)/(v0)/inicio/home-kpis'
import { monthRange } from '@/app/(app)/cobros/month'
import { Page } from '@/components/layout/page'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { addLocalDays, instantToLocal } from '@/lib/time'
import { EMPTY_COPY } from '@/modules/reports/domain/copy'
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
} from './report-blocks'

export const instant = false

export const metadata = { title: 'Reportes' }

const PATH = '/reportes'

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

export default async function ReportesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireCtx()
  if (!can(ctx, 'report.read')) notFound()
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

  // movements y monthTotals reciben el mismo rango (con salón, si hay uno).
  // monthTotals vuelve a leer la caja y es la cifra que se pinta.
  const [, totals, sales, operating, pending, occupancy] = await Promise.all([
    reportsQueries.movements(ctx, queryRange),
    reportsQueries.monthTotals(ctx, queryRange),
    reportsQueries.contractedSales(ctx, queryRange),
    reportsQueries.operatingResults(ctx, queryRange),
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
  ])

  const monthLink = (target: string) => withQuery(PATH, { mes: target, salon })

  return (
    <Page>
      <PageHeader title="Reportes" />
      <nav aria-label="Mes" className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={monthLink(range.prev)} className={buttonVariants({ variant: 'outline' })}>
          Mes anterior
        </Link>
        <p className="inline-flex min-h-11 items-center px-2 text-base font-semibold">
          {range.label}
        </p>
        <Link href={monthLink(range.next)} className={buttonVariants({ variant: 'outline' })}>
          Mes siguiente
        </Link>
      </nav>
      <div className="grid gap-4">
        <FlowBlock totals={totals} dates={dates} venueId={venue} />
        <NetBlock net={totals.net} dates={dates} venueId={venue} />
        <SalesBlock sales={sales} dates={dates} venueId={venue} />
        <SellersBlock sales={sales} dates={dates} venueId={venue} />
        <OperatingBlock rows={operating} dates={dates} venueId={venue} />
        <OccupancyBlock rows={occupancy} dates={dates} venueId={venue} />
        <PendingBlock pending={pending} dates={dates} venueId={venue} />
      </div>
    </Page>
  )
}
