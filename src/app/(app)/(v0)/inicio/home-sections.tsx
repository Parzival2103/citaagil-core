import Link from 'next/link'
import {
  Calendar,
  CalendarDays,
  ChartColumn,
  ChevronRight,
  Clock,
  DollarSign,
  Plus,
  Sparkles,
  Star,
} from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { KpiCard, type KpiTone } from '@/components/ui/kpi'
import { ScheduleList, ScheduleRow } from '@/components/ui/schedule-row'
import { Section } from '@/components/ui/section'
import { instantToLocal } from '@/lib/time'
import { KIND_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentListTitle, type AppointmentListRow } from '@/modules/appointments/queries'
import type { eventsQueries } from '@/modules/events/queries'
import {
  CALENDAR_PAINT,
  calendarKindOf,
  EVENT_STATUS_PAINT,
} from '@/modules/scheduling/status-paint'
import { cn } from 'cn'
import type { HomeKpi, HomeKpiId } from './home-kpis'

const KPI_MARK: Record<HomeKpiId, { tone: KpiTone; Icon: typeof Calendar }> = {
  'eventos-mes': { tone: 'primary', Icon: CalendarDays },
  'cobros-periodo': { tone: 'success', Icon: DollarSign },
  'flujo-neto': { tone: 'lilac', Icon: ChartColumn },
  'pendiente-7-30': { tone: 'warning', Icon: Clock },
}

function kpiMark(id: HomeKpiId) {
  const mark = KPI_MARK[id]
  return {
    tone: mark.tone,
    icon: <mark.Icon className="size-5" aria-hidden="true" />,
  }
}

type AgendaRow = Awaited<ReturnType<typeof eventsQueries.listAgenda>>[number]

const ACTION_LINK = 'inline-flex min-h-11 items-center gap-tight font-semibold text-primary-on-page'

function EmptyMark({ kind }: { kind: 'cita' | 'evento' }) {
  return (
    <div className="relative mx-auto grid size-28 place-items-center" aria-hidden="true">
      <span className="absolute size-24 rounded-full bg-primary/10" />
      <Sparkles className="absolute top-3 right-5 size-3.5 text-primary/50" />
      <Sparkles className="absolute bottom-5 left-4 size-2.5 text-primary/35" />
      <Calendar className="relative size-14 text-muted-foreground" strokeWidth={1.5} />
      <span className="absolute right-3 bottom-3 grid size-8 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm">
        {kind === 'cita' ? <Clock className="size-4" /> : <Star className="size-4" />}
      </span>
    </div>
  )
}

function HomeEmpty({
  kind,
  title,
  description,
  href,
  action,
}: {
  kind: 'cita' | 'evento'
  title: string
  description: string
  href: string
  action: string
}) {
  return (
    <div className="rounded-card bg-card px-6 py-8 text-center shadow-sm ring-1 ring-foreground/10">
      <EmptyMark kind={kind} />
      <p className="mt-4 text-base font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      <Link href={href} className={cn(buttonVariants(), 'mt-5')}>
        <Plus aria-hidden="true" />
        {action}
      </Link>
    </div>
  )
}

/** La última cifra impar ocupa el ancho en móvil para no dejar un hueco; en escritorio vuelve a una columna. */
function mobileSpan(index: number, total: number): string | undefined {
  if (total % 2 === 1 && index === total - 1) return 'col-span-2 lg:col-span-1'
  return undefined
}

export function HomeKpis({ kpis }: { kpis: HomeKpi[] }) {
  const compact = kpis.filter((kpi) => !kpi.figures)
  const split = kpis.filter((kpi) => kpi.figures)
  return (
    <section aria-labelledby="resumen">
      <h2 id="resumen" className="sr-only">
        Resumen
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {compact.map((kpi, index) => (
          <div key={kpi.id} className={cn('flex min-w-0', mobileSpan(index, compact.length))}>
            <KpiCard
              label={kpi.label}
              value={kpi.value}
              {...kpiMark(kpi.id)}
              {...(kpi.href ? { href: kpi.href } : {})}
              {...(kpi.note ? { note: kpi.note } : {})}
            />
          </div>
        ))}
        {split.map((kpi) => (
          <div key={kpi.id} className="col-span-2 flex min-w-0 lg:col-span-1">
            <KpiCard
              label={kpi.label}
              value={kpi.value}
              {...kpiMark(kpi.id)}
              {...(kpi.href ? { href: kpi.href } : {})}
              {...(kpi.figures ? { figures: kpi.figures } : {})}
              {...(kpi.note ? { note: kpi.note } : {})}
            />
          </div>
        ))}
      </div>
    </section>
  )
}

export function UpcomingAppointmentsSection({ rows }: { rows: AppointmentListRow[] }) {
  return (
    <Section
      id="proximas-citas"
      title="Próximas citas"
      className="self-start"
      action={
        <Link href="/citas" className={ACTION_LINK}>
          Ver todas
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <HomeEmpty
          kind="cita"
          title="No tienes citas próximas"
          description="Las citas que agendes aparecerán aquí para que las tengas siempre a la mano."
          href="/citas/nueva"
          action="Nueva cita"
        />
      ) : (
        <ScheduleList>
          {rows.map((a) => {
            const at = instantToLocal(a.startsAt, a.timeZone)
            const seller =
              a.visibility === 'full' ? a.seller.name : a.sellerName
            const venue =
              a.visibility === 'full' ? a.venue?.name : a.venueName
            return (
              <ScheduleRow
                key={a.id}
                href={`/citas/${a.id}`}
                date={at.date}
                title={appointmentListTitle(a)}
                meta={`${at.time} · ${KIND_LABEL[a.kind]}`}
                metaIcon={<Clock />}
                detail={[seller, venue].filter(Boolean).join(' · ')}
                tone="flush"
                mark="border-l-info"
              />
            )
          })}
        </ScheduleList>
      )}
    </Section>
  )
}

export function UpcomingEventsSection({ rows }: { rows: AgendaRow[] }) {
  return (
    <Section
      id="proximos-eventos"
      title="Próximos eventos"
      className="self-start"
      action={
        <Link href="/calendario?vista=agenda" className={ACTION_LINK}>
          Ver todos
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <HomeEmpty
          kind="evento"
          title="No tienes eventos próximos"
          description="Los eventos que registres aparecerán aquí junto con su fecha, salón y estado."
          href="/calendario?reserva=1"
          action="Nueva reserva"
        />
      ) : (
        <ScheduleList>
          {rows.map((e) => {
            const kind = calendarKindOf(e.status)
            return (
              <ScheduleRow
                key={e.eventId}
                {...(e.visibility === 'full' ? { href: `/eventos/${e.eventId}` } : {})}
                date={e.eventDate}
                title={e.customerName}
                aside={e.sellerName}
                {...(kind
                  ? { meta: CALENDAR_PAINT[kind].label, mark: CALENDAR_PAINT[kind].rail }
                  : { meta: EVENT_STATUS_PAINT[e.status].label })}
                detail={e.venueName}
                tone="flush"
              />
            )
          })}
        </ScheduleList>
      )}
    </Section>
  )
}

export function SectionSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-3">
      <div className="h-6 w-40 animate-pulse rounded-md bg-muted" />
      <div className="h-16 animate-pulse rounded-md bg-muted" />
      <div className="h-16 animate-pulse rounded-md bg-muted" />
    </div>
  )
}

export function KpisSkeleton() {
  return <div aria-hidden="true" className="h-20 animate-pulse rounded-lg bg-muted" />
}

export function HeaderSkeleton() {
  return (
    <div aria-hidden="true" className="mb-4 grid gap-3 md:mb-6">
      <div className="h-8 w-32 animate-pulse rounded-md bg-muted" />
      <div className="grid gap-3 lg:grid-cols-4">
        <div className="h-20 w-full max-w-sm animate-pulse rounded-lg bg-muted lg:col-span-2 lg:max-w-none" />
      </div>
    </div>
  )
}
