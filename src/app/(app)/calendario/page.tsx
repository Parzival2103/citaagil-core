import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  daysInMonth,
  formatLongDate,
  formatMonthTitle,
  mondayOffset,
  monthNameOf,
  weekdayOf,
} from '@/lib/calendar-format'
import { addLocalDays, instantToLocal, type LocalDate } from '@/lib/time'
import { requireCtx } from '@/lib/authz/server'
import { AppShell } from '@/components/shell/app-shell'
import { AgendaList, type AgendaItem } from '@/components/calendar/agenda-list'
import { DaySheet } from '@/components/calendar/day-sheet'
import { MonthGrid, type MonthDay } from '@/components/calendar/month-grid'
import { eventsQueries } from '@/modules/events/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { QuickCaptureSheet } from './quick-capture-sheet'

export const instant = false

const INTERES_DOT = 'bg-muted-foreground'
const PATH = '/calendario'

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function isIsoDate(value: string | undefined): value is LocalDate {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function monthStartOf(date: LocalDate): LocalDate {
  return `${date.slice(0, 7)}-01`
}

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value)
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const ctx = await requireCtx()
  const [company, venueList] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
  ])
  const venueCount = venueList.length
  const venues = [
    { id: 'todos', name: 'Todos' },
    ...venueList.map((v) => ({ id: v.id, name: v.name })),
  ]
  const salon = first(query.salon)
  const venue = venueCount > 1 && salon && venues.some((v) => v.id === salon) ? salon : 'todos'
  const vista = first(query.vista) === 'agenda' ? 'agenda' : 'mes'
  const diaParam = first(query.dia)
  const dia = isIsoDate(diaParam) ? diaParam : undefined
  const reserva = first(query.reserva) === '1'

  const today = instantToLocal(new Date(), company.timeZone).date
  const monthParam = first(query.mes)
  const monthStart = isIsoDate(monthParam) ? monthStartOf(monthParam) : monthStartOf(today)

  const viewQuery: Record<string, string | undefined> = {
    salon: venueCount > 1 && venue !== 'todos' ? venue : undefined,
    vista: vista === 'agenda' ? 'agenda' : undefined,
    mes: monthStart !== monthStartOf(today) ? monthStart : undefined,
  }
  const closeHref = withQuery(PATH, viewQuery)
  const reserveHref = withQuery(PATH, { ...viewQuery, ...(dia ? { dia } : {}), reserva: '1' })
  const retryHref = withQuery(PATH, {})

  const dayEvents = dia ? await eventsQueries.listOnDate(ctx, venue, dia) : []
  const showReservation = reserva || (Boolean(dia) && dayEvents.length === 0)
  const showDetail = !showReservation && Boolean(dia) && dayEvents.length > 0

  const frame = (children: ReactNode) => (
    <AppShell
      venueCount={venueCount}
      venues={venues}
      venue={venue}
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      current="calendario"
      venueSelectAction={PATH}
    >
      {children}
    </AppShell>
  )

  const panel =
    showDetail && dia ? (
      <DaySheet
        title={formatLongDate(dia)}
        closeHref={closeHref}
        reserveHref={reserveHref}
        events={dayEvents.map((e) => ({
          id: e.eventId,
          href: `/eventos/${e.eventId}`,
          title: e.customerName,
          detail: 'Interés',
        }))}
      />
    ) : showReservation ? (
      <QuickCaptureSheet
        closeHref={closeHref}
        date={dia ?? today}
        venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
        showVenueField={venueCount > 1}
        defaultVenueId={venue !== 'todos' ? venue : (venueList[0]?.id ?? '')}
      />
    ) : null

  if (vista === 'mes') {
    const monthMarkers = await eventsQueries.listByMonth(ctx, venue, monthStart)
    const byDate = new Map<string, typeof monthMarkers>()
    for (const marker of monthMarkers) {
      const list = byDate.get(marker.eventDate) ?? []
      list.push(marker)
      byDate.set(marker.eventDate, list)
    }

    const total = daysInMonth(monthStart)
    const days: MonthDay[] = []
    for (let d = 1; d <= total; d++) {
      const iso = `${monthStart.slice(0, 7)}-${String(d).padStart(2, '0')}`
      const onDate = byDate.get(iso) ?? []
      days.push({
        iso,
        day: d,
        href: withQuery(PATH, {
          ...viewQuery,
          dia: iso,
          reserva: onDate.length === 0 ? '1' : undefined,
        }),
        ariaLabel:
          onDate.length > 0
            ? `${d} de ${formatMonthTitle(monthStart).split(' ')[0]}, ${onDate.length} con interés`
            : `${d} de ${formatMonthTitle(monthStart).split(' ')[0]}, libre`,
        today: iso === today,
        selected: iso === dia,
        dots: onDate.map((m) => ({ id: m.eventId, className: INTERES_DOT })),
      })
    }

    return frame(
      <div
        className={
          panel ? 'md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-6' : undefined
        }
      >
        <div>
          <h1 className="mb-2 text-sm font-semibold">{formatMonthTitle(monthStart)}</h1>
          <div role="group" aria-label="Vista" className="mb-3 flex gap-2">
            <Link
              href={withQuery(PATH, { ...viewQuery, vista: undefined })}
              aria-current="page"
              className="inline-flex min-h-11 items-center border border-primary-on-page px-3 font-semibold text-primary-on-page"
            >
              Mes
            </Link>
            <Link
              href={withQuery(PATH, { ...viewQuery, vista: 'agenda' })}
              className="inline-flex min-h-11 items-center border border-border bg-card px-3"
            >
              Agenda
            </Link>
          </div>
          <MonthGrid
            leadingBlanks={mondayOffset(monthStart)}
            days={days}
            legend={[{ label: 'Interés', className: INTERES_DOT }]}
          />
        </div>
        {panel}
      </div>,
    )
  }

  const agendaEnd = addLocalDays(today, 60)
  const agendaRows = await eventsQueries.listAgenda(ctx, venue, today, agendaEnd)
  const agenda: AgendaItem[] = []
  let previous = ''
  for (const row of agendaRows) {
    agenda.push({
      id: row.id,
      href: `/eventos/${row.id}`,
      showDate: row.eventDate !== previous,
      day: String(Number(row.eventDate.slice(8, 10))),
      weekday: weekdayOf(row.eventDate as LocalDate).slice(0, 3),
      month: monthNameOf(row.eventDate as LocalDate).slice(0, 3),
      dateLabel: formatLongDate(row.eventDate as LocalDate),
      title: row.customer.name,
      detail: `Interés · ${row.venue.name}`,
    })
    previous = row.eventDate
  }

  return frame(
    <div
      className={
        panel ? 'md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-6' : undefined
      }
    >
      <div>
        <h1 className="mb-2 text-sm font-semibold">{formatMonthTitle(monthStart)}</h1>
        <div role="group" aria-label="Vista" className="mb-3 flex gap-2">
          <Link
            href={withQuery(PATH, { ...viewQuery, vista: undefined })}
            className="inline-flex min-h-11 items-center border border-border bg-card px-3"
          >
            Mes
          </Link>
          <Link
            href={withQuery(PATH, { ...viewQuery, vista: 'agenda' })}
            aria-current="page"
            className="inline-flex min-h-11 items-center border border-primary-on-page px-3 font-semibold text-primary-on-page"
          >
            Agenda
          </Link>
        </div>
        {agenda.length === 0 ? (
          <section className="grid max-w-xl gap-3">
            <h2 className="text-xl font-semibold">Sin eventos con interés en 60 días</h2>
            <p>Hasta el {formatLongDate(agendaEnd)} no hay fechas de interés registradas.</p>
            <Link
              href={reserveHref}
              className="inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground"
            >
              Nueva reserva
            </Link>
          </section>
        ) : (
          <AgendaList
            items={agenda}
            note={`Agenda del ${formatLongDate(today)} al ${formatLongDate(agendaEnd)}.`}
          />
        )}
        <Link href={retryHref} className="sr-only">
          Reintentar
        </Link>
      </div>
      {panel}
    </div>,
  )
}
