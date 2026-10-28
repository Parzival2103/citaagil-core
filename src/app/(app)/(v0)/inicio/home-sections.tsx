import Link from 'next/link'
import { ChevronRight, Clock } from 'lucide-react'
import { KpiCard } from '@/components/ui/kpi'
import { ScheduleList, ScheduleRow } from '@/components/ui/schedule-row'
import { Section } from '@/components/ui/section'
import { instantToLocal } from '@/lib/time'
import { KIND_LABEL } from '@/modules/appointments/domain/labels'
import type { AppointmentListRow } from '@/modules/appointments/queries'
import type { eventsQueries } from '@/modules/events/queries'
import { CALENDAR_PAINT, calendarKindOf } from '@/modules/scheduling/status-paint'
import { cn } from 'cn'
import type { HomeKpi } from './home-kpis'

type AgendaRow = Awaited<ReturnType<typeof eventsQueries.listAgenda>>[number]

const ACTION_LINK = 'inline-flex min-h-11 items-center gap-tight font-semibold text-primary-on-page'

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
      <div className="grid grid-cols-2 items-start gap-3 lg:grid-cols-4">
        {compact.map((kpi, index) => (
          <div key={kpi.id} className={cn('min-w-0', mobileSpan(index, compact.length))}>
            <KpiCard
              label={kpi.label}
              value={kpi.value}
              {...(kpi.href ? { href: kpi.href } : {})}
              {...(kpi.note ? { note: kpi.note } : {})}
            />
          </div>
        ))}
        {split.map((kpi) => (
          <div key={kpi.id} className="col-span-2 min-w-0 lg:col-span-1">
            <KpiCard
              label={kpi.label}
              value={kpi.value}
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
      action={
        <Link href="/citas" className={ACTION_LINK}>
          Ver todas
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin citas próximas.</p>
      ) : (
        <ScheduleList>
          {rows.map((a) => {
            const at = instantToLocal(a.startsAt, a.timeZone)
            return (
              <ScheduleRow
                key={a.id}
                href={`/citas/${a.id}`}
                date={at.date}
                title={a.customer.name}
                meta={`${at.time} · ${KIND_LABEL[a.kind]}`}
                metaIcon={<Clock />}
                detail={[a.seller.name, a.venue?.name].filter(Boolean).join(' · ')}
                tone="flush"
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
      action={
        <Link href="/calendario?vista=agenda" className={ACTION_LINK}>
          Ver todos
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin eventos próximos.</p>
      ) : (
        <ScheduleList>
          {rows.map((e) => {
            const kind = calendarKindOf(e.status)
            return (
              <ScheduleRow
                key={e.id}
                href={`/eventos/${e.id}`}
                date={e.eventDate}
                title={e.customer.name}
                {...(kind ? { meta: CALENDAR_PAINT[kind].label } : {})}
                detail={e.venue.name}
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
      <div className="h-20 w-full max-w-sm animate-pulse rounded-lg bg-muted" />
    </div>
  )
}
