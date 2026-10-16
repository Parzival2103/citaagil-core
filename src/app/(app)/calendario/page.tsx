import type { ReactNode } from 'react'
import Link from 'next/link'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import {
  daysInMonth,
  formatLongDate,
  formatMonthTitle,
  mondayOffset,
  monthNameOf,
  weekdayOf,
} from '@/lib/calendar-format'
import { addLocalDays, instantToLocal, isValidLocalDate, type LocalDate } from '@/lib/time'
import { AppShell } from '@/components/shell/app-shell'
import { AgendaList, type AgendaItem } from '@/components/calendar/agenda-list'
import { DaySheet } from '@/components/calendar/day-sheet'
import { MonthGrid, type MonthDay, type MonthDot } from '@/components/calendar/month-grid'
import { eventsQueries } from '@/modules/events/queries'
import { schedulingQueries } from '@/modules/scheduling/queries'
import {
  CALENDAR_ORDER,
  CALENDAR_PAINT,
  calendarKindOf,
  daySummary,
  type CalendarKind,
} from '@/modules/scheduling/status-paint'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { AdminBlockSheet } from './admin-block-sheet'
import { QuickCaptureSheet } from './quick-capture-sheet'
import { RemoveBlockButton } from './remove-block-button'

export const instant = false

const PATH = '/calendario'
const LEGEND = CALENDAR_ORDER.map((kind) => ({
  label: CALENDAR_PAINT[kind].label,
  className: CALENDAR_PAINT[kind].dot,
}))

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function isIsoDate(value: string | undefined): value is LocalDate {
  // Con `parseDate` estricto, `?dia=2030-02-31` haría fallar la página: se trata como ausente.
  return typeof value === 'string' && isValidLocalDate(value)
}

function monthStartOf(date: LocalDate): LocalDate {
  return `${date.slice(0, 7)}-01`
}

function nextMonthStartOf(monthStart: LocalDate): LocalDate {
  return `${addLocalDays(monthStart, 31).slice(0, 7)}-01`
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
  const canBlock = can(ctx, 'venue.block')
  const bloqueo = canBlock && first(query.bloqueo) === '1'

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
  const blockHref = canBlock && dia ? withQuery(PATH, { ...viewQuery, dia, bloqueo: '1' }) : null
  const retryHref = withQuery(PATH, {})

  const dayEvents = dia ? await eventsQueries.listOnDate(ctx, venue, dia) : []
  const dayBlocks = dia
    ? await schedulingQueries.listBlocks(ctx, venue, dia, addLocalDays(dia, 1), company.timeZone)
    : []
  // "Libre" = sin interés ni ocupación real. Un día con solo un bloqueo abre la hoja de día.
  const dayIsFree = dayEvents.length === 0 && dayBlocks.length === 0
  const showBlockForm = bloqueo && Boolean(dia)
  const showReservation = !showBlockForm && (reserva || (Boolean(dia) && dayIsFree))
  const showDetail = !showBlockForm && !showReservation && Boolean(dia)

  const blockVenues = venueList
    .filter((v) => v.occupancyMode !== 'SHIFTS')
    .map((v) => ({ id: v.id, name: v.name, occupancyMode: v.occupancyMode }))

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
    showBlockForm && dia ? (
      <AdminBlockSheet
        closeHref={closeHref}
        date={dia}
        venues={blockVenues}
        defaultVenueId={
          blockVenues.some((v) => v.id === venue) ? venue : (blockVenues[0]?.id ?? '')
        }
      />
    ) : showDetail && dia ? (
      <DaySheet
        title={formatLongDate(dia)}
        closeHref={closeHref}
        reserveHref={reserveHref}
        blockHref={blockHref}
        events={dayEvents.flatMap((e) => {
          const kind = calendarKindOf(e.status)
          return kind
            ? [
                {
                  id: e.eventId,
                  href: `/eventos/${e.eventId}`,
                  title: e.customerName,
                  detail: `${CALENDAR_PAINT[kind].label} · ${e.venueName}`,
                },
              ]
            : []
        })}
        blocks={dayBlocks.map((b) => ({
          id: b.id,
          title: b.reason ?? 'Bloqueo',
          detail: `Bloqueo · ${b.venueName}`,
          action: canBlock ? <RemoveBlockButton occupancyId={b.id} /> : null,
        }))}
      />
    ) : showReservation ? (
      <QuickCaptureSheet
        closeHref={closeHref}
        date={dia ?? today}
        venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
        showVenueField={venueCount > 1}
        defaultVenueId={venue !== 'todos' ? venue : (venueList[0]?.id ?? '')}
        blockHref={blockHref}
      />
    ) : null

  if (vista === 'mes') {
    const [monthMarkers, monthBlocks] = await Promise.all([
      eventsQueries.listByMonth(ctx, venue, monthStart),
      schedulingQueries.listBlocks(
        ctx,
        venue,
        monthStart,
        nextMonthStartOf(monthStart),
        company.timeZone,
      ),
    ])
    const byDate = new Map<string, { kinds: CalendarKind[]; dots: MonthDot[] }>()
    const slotOf = (date: string) => {
      const existing = byDate.get(date)
      if (existing) return existing
      const created = { kinds: [] as CalendarKind[], dots: [] as MonthDot[] }
      byDate.set(date, created)
      return created
    }
    for (const marker of monthMarkers) {
      const kind = calendarKindOf(marker.status)
      if (!kind) continue
      const slot = slotOf(marker.eventDate)
      slot.kinds.push(kind)
      slot.dots.push({ id: marker.eventId, className: CALENDAR_PAINT[kind].dot })
    }
    for (const block of monthBlocks) {
      for (const date of block.dates) {
        const slot = slotOf(date)
        slot.kinds.push('bloqueo')
        slot.dots.push({ id: `${block.id}:${date}`, className: CALENDAR_PAINT.bloqueo.dot })
      }
    }

    const monthName = monthNameOf(monthStart)
    const total = daysInMonth(monthStart)
    const days: MonthDay[] = []
    for (let d = 1; d <= total; d++) {
      const iso = `${monthStart.slice(0, 7)}-${String(d).padStart(2, '0')}`
      const onDate = byDate.get(iso) ?? { kinds: [], dots: [] }
      days.push({
        iso,
        day: d,
        href: withQuery(PATH, {
          ...viewQuery,
          dia: iso,
          reserva: onDate.kinds.length === 0 ? '1' : undefined,
        }),
        ariaLabel: `${d} de ${monthName}, ${daySummary(onDate.kinds)}`,
        today: iso === today,
        selected: iso === dia,
        dots: onDate.dots,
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
          <MonthGrid leadingBlanks={mondayOffset(monthStart)} days={days} legend={LEGEND} />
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
    const kind = calendarKindOf(row.status)
    if (!kind) continue
    agenda.push({
      id: row.id,
      href: `/eventos/${row.id}`,
      showDate: row.eventDate !== previous,
      day: String(Number(row.eventDate.slice(8, 10))),
      weekday: weekdayOf(row.eventDate as LocalDate).slice(0, 3),
      month: monthNameOf(row.eventDate as LocalDate).slice(0, 3),
      dateLabel: formatLongDate(row.eventDate as LocalDate),
      title: row.customer.name,
      detail: `${CALENDAR_PAINT[kind].label} · ${row.venue.name}`,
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
            <h2 className="text-xl font-semibold">Sin eventos en 60 días</h2>
            <p>Hasta el {formatLongDate(agendaEnd)} no hay eventos registrados.</p>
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
