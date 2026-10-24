import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Section } from '@/components/ui/section'
import { formatLongDate } from '@/lib/calendar-format'
import { instantToLocal } from '@/lib/time'
import { KIND_LABEL } from '@/modules/appointments/domain/labels'
import type { AppointmentListRow } from '@/modules/appointments/queries'
import type { eventsQueries } from '@/modules/events/queries'
import { CALENDAR_PAINT, calendarKindOf } from '@/modules/scheduling/status-paint'
import { cn } from 'cn'
import type { HomeKpi } from './home-kpis'

type AgendaRow = Awaited<ReturnType<typeof eventsQueries.listAgenda>>[number]

const ACTION_LINK = 'inline-flex min-h-11 items-center font-semibold text-primary-on-page'

export function HomeKpis({ kpis }: { kpis: HomeKpi[] }) {
  // Una sola cifra no merece una celda de 1/5: se pinta como banda a lo ancho. Cuando V6/V7
  // agreguen tarjetas, vuelve la retícula sin tocar nada más.
  const solo = kpis.length === 1
  return (
    <section aria-labelledby="resumen">
      <h2 id="resumen" className="sr-only">
        Resumen
      </h2>
      <div className={solo ? undefined : 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5'}>
        {kpis.map((kpi) => (
          <Card
            key={kpi.id}
            className={cn('px-4', solo && 'flex-row items-center justify-between gap-4')}
          >
            <dl className="grid gap-1">
              <dt className="text-sm text-muted-foreground">{kpi.label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{kpi.value}</dd>
            </dl>
            {kpi.href ? (
              <Link
                href={kpi.href}
                className={buttonVariants({
                  variant: 'secondary',
                  size: 'sm',
                  className: 'rounded-full',
                })}
              >
                Ver
                <span className="sr-only"> {kpi.label}</span>
              </Link>
            ) : null}
          </Card>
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
        </Link>
      }
    >
      {rows.length === 0 ? (
        <EmptyState
          title="Sin citas próximas"
          action={
            <Link href="/citas/nueva" className={cn(buttonVariants(), 'w-fit')}>
              Agendar cita
            </Link>
          }
        />
      ) : (
        <ul>
          {rows.map((a) => {
            const at = instantToLocal(a.startsAt, a.timeZone)
            return (
              <li key={a.id} className="border-t border-border">
                <Link href={`/citas/${a.id}`} className="block min-h-11 py-3">
                  <span className="block font-semibold [overflow-wrap:anywhere]">
                    {a.customer.name}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {formatLongDate(at.date)} · {at.time} · {KIND_LABEL[a.kind]}
                  </span>
                  <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">
                    {[a.seller.name, a.venue?.name].filter(Boolean).join(' · ')}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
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
        </Link>
      }
    >
      {rows.length === 0 ? (
        <EmptyState
          title="Sin eventos próximos"
          action={
            <Link href="/calendario?reserva=1" className={cn(buttonVariants(), 'w-fit')}>
              Nueva reserva
            </Link>
          }
        />
      ) : (
        <ul>
          {rows.map((e) => {
            const kind = calendarKindOf(e.status)
            return (
              <li key={e.id} className="border-t border-border">
                <Link href={`/eventos/${e.id}`} className="block min-h-11 py-3">
                  <span className="block font-semibold [overflow-wrap:anywhere]">
                    {e.customer.name}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {formatLongDate(e.eventDate)}
                    {kind ? ` · ${CALENDAR_PAINT[kind].label}` : ''}
                  </span>
                  <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">
                    {e.venue.name}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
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
