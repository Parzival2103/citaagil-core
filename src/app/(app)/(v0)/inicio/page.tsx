import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Suspense } from 'react'
import { monthRange } from '@/app/(app)/cobros/month'
import { Page } from '@/components/layout/page'
import { buttonVariants } from '@/components/ui/button'
import { can, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { formatMoney } from '@/lib/money'
import { areaOn, currentPlan } from '@/lib/plan'
import { ITEM_LABEL, checklistRows } from '@/modules/onboarding/links'
import { collectedInPeriod, monthTotals } from '@/modules/reports/domain/cash'
import { reportsQueries } from '@/modules/reports/queries'
import { loadOnboarding } from '@/usecases/onboarding-progress'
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
import { OnboardingStrip } from './onboarding-strip'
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
    <Page className="pt-1.5 md:pt-3.5">
      <Suspense fallback={<HeaderSkeleton />}>
        <HomeHeader ctx={ctx} salon={salon} />
      </Suspense>
      <Suspense fallback={null}>
        <OnboardingSection ctx={ctx} />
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
  const single = venues.length === 1 ? venues[0]?.name : undefined
  const title = single ?? 'Inicio'
  const scopeLine = venues.length === 0 ? 'Sin salones asignados' : undefined
  const reserveHref =
    venue === 'todos' || venues.length < 2
      ? '/calendario?reserva=1'
      : `/calendario?reserva=1&salon=${venue}`
  const dateHref =
    venue !== 'todos' && venues.length > 1 ? `/calendario?salon=${venue}` : '/calendario'
  const date = <HomeDate today={today} href={dateHref} />
  const actions = (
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
  )
  // Una sola estructura que se reacomoda: en el teléfono va en columna (título, fecha, botones); en
  // tableta los botones quedan arriba a la derecha, como PageHeader; en computadora la fecha ocupa 2
  // de las 4 columnas de los KPI y los botones van a su altura, sobre los KPI 3 y 4.
  return (
    <div className="mb-4 grid gap-3 md:mb-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-start lg:grid-cols-4 lg:items-center">
      <div className="min-w-0 md:col-start-1 md:row-start-1 lg:col-span-4">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere]">
          {title}
        </h1>
        {scopeLine ? <p className="mt-1 text-muted-foreground">{scopeLine}</p> : null}
      </div>
      <div className="min-w-0 md:col-start-1 md:row-start-2 lg:col-span-2">{date}</div>
      <div
        role="group"
        aria-label="Acciones"
        className="flex flex-wrap gap-2 md:col-start-2 md:row-span-2 md:row-start-1 lg:col-span-2 lg:col-start-3 lg:row-span-1 lg:row-start-2 lg:justify-end"
      >
        {actions}
      </div>
    </div>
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
    const rows = await reportsQueries.movements(ctx, movementRange)
    if (cobros) collectedLabel = formatMoney(collectedInPeriod(rows))
    if (reports) netLabel = formatMoney(monthTotals(rows).net)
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

async function OnboardingSection({ ctx }: { ctx: Ctx }) {
  const view = await loadOnboarding(ctx)
  if (!view || view.progress.allDone) return null
  const { progress } = view
  return (
    <OnboardingStrip
      rows={checklistRows(progress, view.latestBookingId)}
      doneCount={progress.doneCount}
      total={progress.total}
      nextLabel={progress.next ? ITEM_LABEL[progress.next] : null}
    />
  )
}
