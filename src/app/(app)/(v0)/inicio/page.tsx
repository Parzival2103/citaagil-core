import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Suspense } from 'react'
import { monthRange } from '@/app/(app)/cobros/month'
import { Page } from '@/components/layout/page'
import { buttonVariants } from '@/components/ui/button'
import { PageHeader } from '@/components/ui/page-header'
import { can, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { Prisma, prisma } from '@/lib/db'
import { formatMoney } from '@/lib/money'
import { areaOn, currentPlan } from '@/lib/plan'
import { collectedInPeriod, monthTotals } from '@/modules/reports/domain/cash'
import { reportsQueries } from '@/modules/reports/queries'
import { cn } from 'cn'
import {
  loadHomeScope,
  loadMonthEvents,
  loadUpcomingAppointments,
  loadUpcomingEvents,
} from './data'
import { HomeDate } from './home-date'
import { buildHomeKpis } from './home-kpis'
import { HomePendingPanel } from './home-pending'
import {
  HeaderSkeleton,
  HomeKpis,
  KpisSkeleton,
  SectionSkeleton,
  UpcomingAppointmentsSection,
  UpcomingEventsSection,
} from './home-sections'
import { loadHomePending } from './pending'

export const instant = false

export const metadata = { title: 'Inicio' }

async function sumCollected(
  ctx: Ctx,
  range: { from: Date; to: Date; venueId?: string },
): Promise<bigint> {
  const scope =
    ctx.venueIds === 'ALL'
      ? Prisma.empty
      : ctx.venueIds.length === 0
        ? Prisma.sql`AND false`
        : Prisma.sql`AND venue_id = ANY(ARRAY[${Prisma.join(ctx.venueIds)}]::text[])`
  const venueId = range.venueId
  const selected =
    !venueId
      ? Prisma.empty
      : ctx.venueIds !== 'ALL' && !ctx.venueIds.includes(venueId)
        ? Prisma.sql`AND false`
        : Prisma.sql`AND venue_id = ${venueId}`
  const rows = await prisma.$queryRaw<{ total: bigint }[]>`
    SELECT COALESCE(SUM(signed_amount), 0)::bigint AS total
    FROM cash_movements
    WHERE effective_at >= ${range.from}
      AND effective_at < ${range.to}
      AND source IN ('PAYMENT', 'PAYMENT_REVERSAL', 'REFUND', 'REFUND_VOID')
      ${scope}
      ${selected}
  `
  return rows[0]?.total ?? 0n
}

export default async function InicioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireCtx()
  const q = await searchParams
  const salon = typeof q.salon === 'string' ? q.salon : undefined
  const appointments = areaOn(currentPlan().name, 'appointments')
  return (
    <Page>
      <Suspense fallback={<HeaderSkeleton />}>
        <HomeHeader ctx={ctx} salon={salon} />
      </Suspense>
      <Suspense fallback={<KpisSkeleton />}>
        <HomeKpisSection ctx={ctx} salon={salon} />
      </Suspense>
      <div className="mt-section grid items-start gap-section md:mt-page lg:grid-cols-2">
        {appointments ? (
          <Suspense fallback={<SectionSkeleton />}>
            <UpcomingAppointments ctx={ctx} salon={salon} />
          </Suspense>
        ) : null}
        <Suspense fallback={<SectionSkeleton />}>
          <UpcomingEvents ctx={ctx} salon={salon} />
        </Suspense>
      </div>
      <Suspense fallback={null}>
        <PendingSection ctx={ctx} salon={salon} />
      </Suspense>
    </Page>
  )
}

async function HomeHeader({ ctx, salon }: { ctx: Ctx; salon: string | undefined }) {
  const { venues, venue, today } = await loadHomeScope(ctx, salon)
  const scopeLine =
    venues.length === 0
      ? 'Sin salones asignados'
      : venues.length === 1
        ? venues[0]?.name
        : undefined
  const reserveHref =
    venue === 'todos' || venues.length < 2
      ? '/calendario?reserva=1'
      : `/calendario?reserva=1&salon=${venue}`
  const dateHref =
    venue !== 'todos' && venues.length > 1 ? `/calendario?salon=${venue}` : '/calendario'
  return (
    <PageHeader
      title="Inicio"
      {...(scopeLine ? { description: scopeLine } : {})}
      meta={<HomeDate today={today} href={dateHref} />}
      actions={
        <div className="flex w-full gap-2 md:w-auto">
          <Link
            href={reserveHref}
            className={cn(buttonVariants(), 'min-w-0 flex-[3] justify-center md:flex-none')}
          >
            <Plus aria-hidden="true" />
            Nueva reserva
          </Link>
          {areaOn(currentPlan().name, 'appointments') ? (
            <Link
              href="/citas/nueva"
              className={cn(
                buttonVariants({ variant: 'outline' }),
                'min-w-0 flex-[2] justify-center md:flex-none',
              )}
            >
              Agendar cita
            </Link>
          ) : null}
        </div>
      }
    />
  )
}

async function HomeKpisSection({ ctx, salon }: { ctx: Ctx; salon: string | undefined }) {
  const [{ company, venue, venues, monthStart, today }, events] = await Promise.all([
    loadHomeScope(ctx, salon),
    loadMonthEvents(ctx, salon),
  ])
  const params = new URLSearchParams({ mes: monthStart })
  if (venue !== 'todos' && venues.length > 1) params.set('salon', venue)
  const plan = currentPlan().name
  const reports = areaOn(plan, 'reports')
  const cobros = areaOn(plan, 'cobros')
  let collectedLabel: string | undefined
  let netLabel: string | undefined
  let pending: { seven: string; thirty: string } | undefined
  if (reports && can(ctx, 'report.read')) {
    const collection = await reportsQueries.pendingCollection(ctx, {
      today,
      timeZone: company.timeZone,
      ...(venue === 'todos' ? {} : { venueId: venue }),
    })
    pending = { seven: formatMoney(collection.seven), thirty: formatMoney(collection.thirty) }
  }
  if (can(ctx, 'cash.read') && (cobros || reports)) {
    const mes = monthStart.slice(0, 7)
    const range = monthRange(mes, company.timeZone, new Date())
    const movementRange =
      venue !== 'todos' && venues.length > 1
        ? { from: range.from, to: range.to, venueId: venue }
        : { from: range.from, to: range.to }
    if (reports) {
      const rows = await reportsQueries.movements(ctx, movementRange)
      if (cobros) collectedLabel = formatMoney(collectedInPeriod(rows))
      netLabel = formatMoney(monthTotals(rows).net)
    } else {
      collectedLabel = formatMoney(await sumCollected(ctx, movementRange))
    }
  }
  return (
    <HomeKpis
      kpis={buildHomeKpis({
        monthEvents: events.length,
        monthHref: `/calendario?${params.toString()}`,
        ...(collectedLabel !== undefined ? { collectedLabel } : {}),
        ...(netLabel !== undefined ? { netLabel } : {}),
        ...(pending !== undefined ? { pending } : {}),
      })}
    />
  )
}

async function UpcomingAppointments({ ctx, salon }: { ctx: Ctx; salon: string | undefined }) {
  return <UpcomingAppointmentsSection rows={await loadUpcomingAppointments(ctx, salon)} />
}

async function UpcomingEvents({ ctx, salon }: { ctx: Ctx; salon: string | undefined }) {
  return <UpcomingEventsSection rows={await loadUpcomingEvents(ctx, salon)} />
}

async function PendingSection({ ctx, salon }: { ctx: Ctx; salon: string | undefined }) {
  const { venue } = await loadHomeScope(ctx, salon)
  return (
    <HomePendingPanel items={await loadHomePending(ctx, venue === 'todos' ? undefined : venue)} />
  )
}
