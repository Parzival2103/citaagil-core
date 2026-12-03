import type { ReactNode } from 'react'
import { ViewTransition } from 'react'
import Link from 'next/link'
import { CalendarDays, List, Plus } from 'lucide-react'
import { can, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import {
  daysInMonth,
  formatLongDate,
  formatShortDate,
  mondayOffset,
  monthNameOf,
} from '@/lib/calendar-format'
import { areaOn, currentPlan } from '@/lib/plan'
import {
  addLocalDays,
  instantToLocal,
  isValidLocalDate,
  startOfLocalDay,
  type LocalDate,
} from '@/lib/time'
import { Page } from '@/components/layout/page'
import { MonthSwitch } from '@/components/month-switch'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Surface } from '@/components/ui/surface'
import { cn } from 'cn'
import { AgendaList, type AgendaItem } from '@/components/calendar/agenda-list'
import { DaySheet } from '@/components/calendar/day-sheet'
import { MonthGrid, type MonthDay } from '@/components/calendar/month-grid'
import { dayTarget } from '@/components/calendar/day-link'
import { dayAriaLabel, pastDay, reserveDay, showsReservation } from '@/components/calendar/past-day'
import { appointmentsQueries } from '@/modules/appointments/queries'
import { eventsQueries } from '@/modules/events/queries'
import { scheduleTitle } from '@/modules/events/visibility'
import { buildDayMarks, dayMarksSummary } from '@/modules/scheduling/calendar-days'
import { schedulingQueries } from '@/modules/scheduling/queries'
import {
  CALENDAR_ORDER,
  CALENDAR_PAINT,
  calendarKindOf,
  EVENT_STATUS_PAINT,
  includeOnCalendar,
} from '@/modules/scheduling/status-paint'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { AdminBlockSheet } from './admin-block-sheet'
import { QuickCaptureSheet } from './quick-capture-sheet'
import { RemoveBlockButton } from './remove-block-button'

export const instant = false

export const metadata = { title: 'Calendario' }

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

/**
 * Citas del rango [from, to) en fechas locales, sin las canceladas (igual que los eventos
 * cancelados). Solo con el área de citas del plan y el permiso de citas; `listRange` aplica el
 * alcance del actor. Cada cita trae su fecha en su propia zona.
 */
async function loadCitas(ctx: Ctx, venue: string, from: LocalDate, to: LocalDate, tz: string) {
  if (!areaOn(currentPlan().name, 'appointments') || !can(ctx, 'appointment.write')) return []
  const rows = await appointmentsQueries.listRange(ctx, {
    from: startOfLocalDay(from, tz),
    to: startOfLocalDay(to, tz),
    ...(venue !== 'todos' ? { venueId: venue } : {}),
  })
  return rows
    .filter((a) => a.visibility === 'row' || a.status !== 'CANCELLED')
    .map((a) => {
      const at = instantToLocal(a.startsAt, a.timeZone)
      const venue = a.visibility === 'full' ? a.venue?.name : a.venueName
      const title = a.visibility === 'full' ? a.customer.name : a.sellerName
      return {
        id: a.id,
        date: at.date,
        href: `/citas/${a.id}`,
        title,
        detail: ['Cita', at.time, venue].filter(Boolean).join(' · '),
      }
    })
}

function CalendarSwap({ vista, children }: { vista: 'mes' | 'agenda'; children: ReactNode }) {
  return (
    <ViewTransition
      key={vista}
      name="calendar-view"
      default="none"
      update="none"
      share={{ 'calendar-swap': 'calendar-swap', default: 'none' }}
      enter={{ 'calendar-swap': 'calendar-swap', default: 'none' }}
      exit={{ 'calendar-swap': 'calendar-swap', default: 'none' }}
    >
      {children}
    </ViewTransition>
  )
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
  const salon = first(query.salon)
  const venue = venueCount > 1 && salon && venueList.some((v) => v.id === salon) ? salon : 'todos'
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
  // Un día pasado no se conserva en «Nueva reserva»: el botón abre la hoja en la fecha por defecto.
  const reserveDia = reserveDay(dia, today)
  const reserveHref = withQuery(PATH, {
    ...viewQuery,
    ...(reserveDia ? { dia: reserveDia } : {}),
    reserva: '1',
  })
  const blockHref = canBlock && dia ? withQuery(PATH, { ...viewQuery, dia, bloqueo: '1' }) : null
  const retryHref = withQuery(PATH, {})

  const dayEvents = dia ? await eventsQueries.listOnDate(ctx, venue, dia) : []
  const dayBlocks = dia
    ? await schedulingQueries.listBlocks(ctx, venue, dia, addLocalDays(dia, 1), company.timeZone)
    : []
  const dayOccupancies = dia
    ? await schedulingQueries.listEventOccupancies(
        ctx,
        venue,
        dia,
        addLocalDays(dia, 1),
        company.timeZone,
      )
    : []
  // Eventos de otra fecha cuya ocupación (cruce de medianoche o buffer) cae en este día (C-6).
  const spillover = dayOccupancies.filter((o) => !dayEvents.some((e) => e.eventId === o.eventId))
  // "Libre" = sin interés ni ocupación real. Un día con solo un bloqueo abre la hoja de día.
  const dayCitas = dia
    ? await loadCitas(ctx, venue, dia, addLocalDays(dia, 1), company.timeZone)
    : []
  const dayIsFree =
    dayEvents.length === 0 &&
    spillover.length === 0 &&
    dayBlocks.length === 0 &&
    dayCitas.length === 0
  const showBlockForm = bloqueo && Boolean(dia)
  // Un día pasado no abre una reserva nueva aunque esté libre; se abre para ver lo que ya hay.
  const showReservation = showsReservation({ dia, today, reserva, showBlockForm, dayIsFree })
  const showDetail = !showBlockForm && !showReservation && Boolean(dia)

  const blockVenues = venueList
    .filter((v) => v.occupancyMode !== 'SHIFTS')
    .map((v) => ({ id: v.id, name: v.name, occupancyMode: v.occupancyMode }))

  const header = (
    <PageHeader
      title="Calendario"
      description="Mes y agenda de tus salones"
      actions={
        // `flex-wrap` + `min-w-max`: si el botón no cabe junto a la vista, baja a su propia fila
        // a todo lo ancho en vez de recortar «Nueva reserva» (a 390 px no cabe al lado).
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 md:w-auto md:flex-nowrap">
          <SegmentedControl
            label="Vista"
            appearance="soft"
            toggle
            items={[
              {
                href: withQuery(PATH, { ...viewQuery, vista: undefined }),
                label: 'Mes',
                active: vista === 'mes',
                icon: <CalendarDays aria-hidden="true" />,
              },
              {
                href: withQuery(PATH, { ...viewQuery, vista: 'agenda' }),
                label: 'Agenda',
                active: vista === 'agenda',
                icon: <List aria-hidden="true" />,
              },
            ]}
          />
          <Link
            href={reserveHref}
            className={cn(
              buttonVariants(),
              'min-w-max flex-1 justify-center shadow-sm md:flex-none',
            )}
          >
            <Plus aria-hidden="true" />
            Nueva reserva
          </Link>
        </div>
      }
    />
  )

  // Salón y vista se conservan; `dia` y el resto no, igual que las flechas de siempre.
  const monthNav = (
    <MonthSwitch
      base={PATH}
      params={{
        ...(viewQuery.salon ? { salon: viewQuery.salon } : {}),
        ...(viewQuery.vista ? { vista: viewQuery.vista } : {}),
      }}
      today={today}
      selected={monthStart}
      className="mb-3"
    >
      {/* En el mes en curso «Hoy» no lleva a otro mes; sin él, el nombre del mes cabe a 390 px. */}
      {monthStart !== monthStartOf(today) ? (
        <Link
          href={withQuery(PATH, { salon: viewQuery.salon, vista: viewQuery.vista })}
          aria-label={`Ir a hoy, ${formatLongDate(today)}`}
          className={cn(buttonVariants({ variant: 'outline' }), 'ml-auto')}
        >
          Hoy
        </Link>
      ) : null}
    </MonthSwitch>
  )

  const frame = (children: ReactNode) => (
    <Page>
      <Surface>{children}</Surface>
    </Page>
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
        events={[
          ...dayEvents.flatMap((e) => {
            if (!includeOnCalendar(e)) return []
            const kind = calendarKindOf(e.status)
            const statusLabel = kind
              ? CALENDAR_PAINT[kind].label
              : EVENT_STATUS_PAINT[e.status].label
            return [
              {
                id: e.eventId,
                href: `/eventos/${e.eventId}`,
                title: scheduleTitle(e),
                detail: `${statusLabel} · ${e.venueName}`,
              },
            ]
          }),
          ...spillover.flatMap((o) => {
            if (!includeOnCalendar(o)) return []
            const kind = calendarKindOf(o.status)
            const statusLabel = kind
              ? CALENDAR_PAINT[kind].label
              : EVENT_STATUS_PAINT[o.status].label
            return [
              {
                id: o.eventId,
                href: `/eventos/${o.eventId}`,
                title: o.label,
                detail: `${statusLabel} · ${o.venueName} · evento del ${formatShortDate(o.eventDate)}`,
              },
            ]
          }),
          ...dayCitas.map(({ id, href, title, detail }) => ({ id, href, title, detail })),
        ]}
        blocks={dayBlocks.map((b) => ({
          id: b.id,
          title: b.reason ?? 'Bloqueo',
          detail: `Bloqueo · ${b.venueName}`,
          action: canBlock ? (
            <RemoveBlockButton
              occupancyId={b.id}
              summary={`${b.reason ?? 'Bloqueo'} · ${b.venueName} · ${formatLongDate(dia)}`}
            />
          ) : null,
        }))}
      />
    ) : showReservation ? (
      <QuickCaptureSheet
        closeHref={closeHref}
        date={dia ?? today}
        today={today}
        venues={venueList.map((v) => ({ id: v.id, name: v.name }))}
        showVenueField={venueCount > 1}
        defaultVenueId={venue !== 'todos' ? venue : (venueList[0]?.id ?? '')}
        blockHref={blockHref}
      />
    ) : null

  if (vista === 'mes') {
    const monthEnd = nextMonthStartOf(monthStart)
    const [monthMarkers, monthOccupancies, monthBlocks, monthCitas] = await Promise.all([
      eventsQueries.listByMonth(ctx, venue, monthStart),
      schedulingQueries.listEventOccupancies(ctx, venue, monthStart, monthEnd, company.timeZone),
      schedulingQueries.listBlocks(ctx, venue, monthStart, monthEnd, company.timeZone),
      loadCitas(ctx, venue, monthStart, monthEnd, company.timeZone),
    ])
    const marks = buildDayMarks({
      events: monthMarkers.map((m) => ({
        eventId: m.eventId,
        eventDate: m.eventDate,
        status: m.status,
        visibility: m.visibility,
      })),
      occupancies: monthOccupancies.map((o) => ({
        eventId: o.eventId,
        status: o.status,
        dates: o.dates,
        visibility: o.visibility,
      })),
      blocks: monthBlocks,
      appointments: monthCitas,
    })

    const citaIds = new Set(monthCitas.map((c) => c.id))
    const monthName = monthNameOf(monthStart)
    const total = daysInMonth(monthStart)
    const labelsByDate = new Map<string, string[]>()
    for (const m of monthMarkers) {
      if (!includeOnCalendar(m)) continue
      const list = labelsByDate.get(m.eventDate) ?? []
      list.push(scheduleTitle(m))
      labelsByDate.set(m.eventDate, list)
    }
    const days: MonthDay[] = []
    for (let d = 1; d <= total; d++) {
      const iso = `${monthStart.slice(0, 7)}-${String(d).padStart(2, '0')}`
      const onDate = marks.get(iso) ?? []
      const past = pastDay(iso, today)
      // Un día con un solo evento o una sola cita va directo a él; el resto abre la hoja (o la reserva si está libre).
      const target = dayTarget(
        onDate.map((m) => ({
          href:
            m.kind === 'bloqueo' ? null : citaIds.has(m.id) ? `/citas/${m.id}` : `/eventos/${m.id}`,
        })),
        past,
      )
      days.push({
        iso,
        day: d,
        href:
          target.to === 'item'
            ? target.href
            : withQuery(PATH, {
                ...viewQuery,
                dia: iso,
                reserva: target.to === 'form' ? '1' : undefined,
              }),
        ariaLabel: dayAriaLabel(
          `${d} de ${monthName}, ${dayMarksSummary(onDate)}`,
          past,
          iso === today,
        ),
        today: iso === today,
        selected: iso === dia,
        past,
        dots: onDate.flatMap((m) =>
          m.kind !== null ? [{ id: m.id, className: CALENDAR_PAINT[m.kind].dot }] : [],
        ),
        labels: (labelsByDate.get(iso) ?? []).slice(0, 2),
      })
    }

    // En `lg` el panel siempre está (una sola instancia): sin día elegido resume hoy o da una pista.
    let summary: ReactNode = null
    if (!panel) {
      if (today.slice(0, 7) === monthStart.slice(0, 7)) {
        const todayMarks = marks.get(today) ?? []
        const events = todayMarks.flatMap((m) => {
          if (m.kind === 'bloqueo') return []
          const cita = monthCitas.find((c) => c.id === m.id)
          if (cita)
            return [{ id: cita.id, href: cita.href, title: cita.title, detail: cita.detail }]
          const occupancy = monthOccupancies.find((o) => o.eventId === m.id)
          const marker = monthMarkers.find((e) => e.eventId === m.id)
          const title = occupancy?.label ?? (marker ? scheduleTitle(marker) : undefined)
          if (!title) return []
          const statusLabel =
            m.kind !== null ? CALENDAR_PAINT[m.kind].label : EVENT_STATUS_PAINT[m.status].label
          return [
            {
              id: m.id,
              href: `/eventos/${m.id}`,
              title,
              detail: [statusLabel, occupancy?.venueName ?? marker?.venueName]
                .filter(Boolean)
                .join(' · '),
            },
          ]
        })
        const blocks = todayMarks.flatMap((m) => {
          if (m.kind !== 'bloqueo') return []
          const block = monthBlocks.find((b) => b.id === m.id)
          return block
            ? [
                {
                  id: block.id,
                  title: block.reason ?? 'Bloqueo',
                  detail: `Bloqueo · ${block.venueName}`,
                  action: null,
                },
              ]
            : []
        })
        summary = (
          <DaySheet
            mode="resumen"
            title={`Hoy · ${formatLongDate(today)}`}
            closeHref={closeHref}
            reserveHref={reserveHref}
            events={events}
            blocks={blocks}
          />
        )
      } else {
        summary = (
          <div className="lg:border-l lg:border-border lg:pl-5">
            <p className="text-muted-foreground">Toca un día para ver sus eventos.</p>
          </div>
        )
      }
    }

    return frame(
      <>
        {header}
        <CalendarSwap vista="mes">
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6">
            <div className="min-w-0">
              {monthNav}
              <MonthGrid leadingBlanks={mondayOffset(monthStart)} days={days} legend={LEGEND} />
            </div>
            {panel ?? <div className="hidden lg:block">{summary}</div>}
          </div>
        </CalendarSwap>
      </>,
    )
  }

  const agendaEnd = addLocalDays(today, 60)
  const agendaRows = await eventsQueries.listAgenda(ctx, venue, today, agendaEnd)
  const agenda: AgendaItem[] = []
  for (const row of agendaRows) {
    if (!includeOnCalendar(row)) continue
    const kind = calendarKindOf(row.status)
    agenda.push({
      id: row.eventId,
      href: `/eventos/${row.eventId}`,
      day: row.eventDate,
      title: scheduleTitle(row),
      meta: kind ? CALENDAR_PAINT[kind].label : EVENT_STATUS_PAINT[row.status].label,
      mark: kind ? CALENDAR_PAINT[kind].rail : EVENT_STATUS_PAINT[row.status].border,
      detail: row.venueName,
    })
  }

  return frame(
    <>
      {header}
      <CalendarSwap vista="agenda">
        <div
          className={
            panel ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6' : undefined
          }
        >
          <div className="min-w-0">
            {agenda.length === 0 ? (
              <EmptyState
                title="Sin eventos en los próximos 60 días"
                description={`Hasta el ${formatLongDate(agendaEnd)} no hay eventos registrados.`}
                action={
                  <Link href={reserveHref} className={cn(buttonVariants(), 'w-fit')}>
                    Nueva reserva
                  </Link>
                }
              />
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
        </div>
      </CalendarSwap>
    </>,
  )
}
