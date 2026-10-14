import type { ReactNode } from 'react'
import Link from 'next/link'
import { PrototypeShell, prototypeClock } from '@/components/prototype/shell'
import { AgendaList, type AgendaItem } from '@/components/prototype/agenda-list'
import { DaySheet } from '@/components/prototype/day-sheet'
import { MonthGrid, type MonthDay } from '@/components/prototype/month-grid'
import { NewReservation } from '@/components/prototype/new-reservation'
import { requireCtx } from '@/lib/authz/server'
import { showVenueSelect } from '@/modules/prototypes/access'
import { dayIntent, eventsOn } from '@/modules/prototypes/calendar'
import { TODAY, type ProtoStatus } from '@/modules/prototypes/fixtures'
import type { ProtoVenue } from '@/modules/prototypes/kpis'
import { settingsQueries } from '@/modules/settings/queries'

export const instant = false

const PATH = '/prototipo/calendario'
const VENUES = [
  { id: 'todos', name: 'Todos' },
  { id: 'lago', name: 'Jardín del Lago' },
  { id: 'roble', name: 'Salón Roble' },
]
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'] as const
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const
const STATUS_WORD: Record<ProtoStatus, string> = {
  apartado: 'Apartado',
  confirmado: 'Confirmado',
  realizado: 'Realizado',
  bloqueo: 'Bloqueo',
}
const DOT: Record<ProtoStatus, string> = {
  apartado: 'bg-warning',
  confirmado: 'bg-info',
  realizado: 'bg-success',
  bloqueo: 'bg-muted-foreground',
}
const VENUE_WORD = { lago: 'Jardín del Lago', roble: 'Salón Roble' } as const
const STATUSES = ['apartado', 'confirmado', 'realizado', 'bloqueo'] as const

const primaryLink =
  'inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const toggleLink =
  'inline-flex min-h-11 items-center border px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

type Screen = 'carga' | 'error' | 'vacio'
type StatusFilter = 'todos' | ProtoStatus

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function isIsoDate(value: string | undefined): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isStatus(value: string | undefined): value is ProtoStatus {
  return STATUSES.some((status) => status === value)
}

function isScreen(value: string | undefined): value is Screen {
  return value === 'carga' || value === 'error' || value === 'vacio'
}

function chosenVenue(
  salones: string | undefined,
  salon: string | undefined,
): {
  venueCount: number
  venue: ProtoVenue
} {
  if (salones === '1') return { venueCount: 1, venue: 'lago' }
  const venue: ProtoVenue = salon === 'lago' || salon === 'roble' ? salon : 'todos'
  return { venueCount: 2, venue }
}

function splitIso(iso: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return { year: 2026, month: 10, day: 1 }
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
}

function addDays(iso: string, days: number): string {
  const { year, month, day } = splitIso(iso)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function civil(iso: string): { weekday: string; day: number; month: string; year: number } {
  const { year, month, day } = splitIso(iso)
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] ?? ''
  return { weekday, day, month: MONTHS[month - 1] ?? '', year }
}

function longDate(iso: string): string {
  const parts = civil(iso)
  return `${parts.weekday} ${parts.day} de ${parts.month} de ${parts.year}`
}

function withQuery(path: string, values: Record<string, string | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value)
  }
  const query = params.toString()
  return query ? `${path}?${query}` : path
}

function mondayOffset(iso: string): number {
  const { year, month, day } = splitIso(iso)
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7
}

function Loading() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <p className="sr-only">Cargando el calendario</p>
      <div className="h-11 animate-pulse bg-muted motion-reduce:animate-none" />
      <div className="h-64 animate-pulse bg-muted motion-reduce:animate-none" />
      <div className="h-20 animate-pulse bg-muted motion-reduce:animate-none" />
    </div>
  )
}

function ErrorState({ href }: { href: string }) {
  return (
    <section className="grid max-w-xl gap-3">
      <h1 className="text-xl font-semibold">No se pudo cargar el calendario</h1>
      <p>Revisa la conexión e inténtalo de nuevo.</p>
      <Link href={href} className={primaryLink}>
        Reintentar
      </Link>
    </section>
  )
}

export default async function PrototipoCalendarioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const query = await searchParams
  const salones = first(query.salones)
  const estado = first(query.estado)
  const diaParam = first(query.dia)
  const { venueCount, venue } = chosenVenue(salones, first(query.salon))
  const screen = isScreen(estado) ? estado : undefined
  const status: StatusFilter = isStatus(estado) ? estado : 'todos'
  const vista = first(query.vista) === 'agenda' ? 'agenda' : 'mes'
  const reserva = first(query.reserva) === '1'
  const dia = isIsoDate(diaParam) ? diaParam : undefined
  const ctx = await requireCtx()
  const company = await settingsQueries.getCompany()
  const userName = ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'
  const chooseVenue = showVenueSelect(venueCount)
  const empty = screen === 'vacio'

  const scope = {
    salones: salones === '1' ? '1' : undefined,
    salon: chooseVenue && venue !== 'todos' ? venue : undefined,
  }
  const viewQuery = {
    ...scope,
    vista: vista === 'agenda' ? 'agenda' : undefined,
    estado: empty ? 'vacio' : status !== 'todos' ? status : undefined,
  }
  const preserve: Record<string, string> = {}
  if (vista === 'agenda') preserve.vista = 'agenda'
  if (estado && estado !== 'todos') preserve.estado = estado
  if (dia) preserve.dia = dia
  if (reserva) preserve.reserva = '1'

  const dayEvents = dia && !empty ? eventsOn(dia, venue, status) : []
  const intent = dia ? dayIntent(dayEvents) : undefined
  const showReservation = empty
    ? reserva || Boolean(dia)
    : !screen && (reserva || intent === 'reserva')
  const showDetail = !screen && !showReservation && intent === 'detalle'
  const closeHref = withQuery(
    PATH,
    showReservation && reserva && intent === 'detalle' && dia ? { ...viewQuery, dia } : viewQuery,
  )
  const reserveHref = withQuery(PATH, { ...viewQuery, ...(dia ? { dia } : {}), reserva: '1' })
  const retryHref = withQuery(PATH, scope)
  const agendaEnd = addDays(TODAY, 60)
  const defaultVenue = venue === 'roble' ? 'roble' : 'lago'

  const frame = (children: ReactNode) => (
    <PrototypeShell
      venueCount={venueCount}
      venues={VENUES}
      venue={venue}
      companyName={company.name}
      userName={userName}
      clock={prototypeClock(company.timeZone)}
      current="calendario"
      action={PATH}
      preserve={preserve}
    >
      {children}
    </PrototypeShell>
  )

  if (screen === 'carga') return frame(<Loading />)
  if (screen === 'error') return frame(<ErrorState href={retryHref} />)

  const days: MonthDay[] = Array.from({ length: 31 }, (_, index) => {
    const day = index + 1
    const iso = `2026-10-${String(day).padStart(2, '0')}`
    const list = empty ? [] : eventsOn(iso, venue, status)
    const described =
      list.length > 0
        ? list.map((event) => `${STATUS_WORD[event.status]} ${event.title}`).join(', ')
        : 'libre'
    const todayNote = iso === TODAY ? ', hoy' : ''
    return {
      iso,
      day,
      href: withQuery(PATH, { ...viewQuery, dia: iso }),
      ariaLabel: `${day} de octubre${todayNote}, ${described}`,
      today: iso === TODAY,
      selected: iso === dia,
      dots: list.map((event) => ({ id: event.id, className: DOT[event.status] })),
    }
  })

  const agenda: AgendaItem[] = []
  if (!empty) {
    let cursor = TODAY
    let previous = ''
    while (cursor <= agendaEnd) {
      for (const event of eventsOn(cursor, venue, status)) {
        const parts = civil(event.date)
        agenda.push({
          id: event.id,
          href:
            event.status === 'bloqueo'
              ? withQuery(PATH, { ...viewQuery, dia: event.date })
              : `/prototipo/evento?id=${event.id}`,
          showDate: event.date !== previous,
          day: String(parts.day),
          weekday: parts.weekday.slice(0, 3),
          month: parts.month.slice(0, 3),
          dateLabel: longDate(event.date),
          title: event.title,
          detail: `${STATUS_WORD[event.status]} · ${VENUE_WORD[event.venue]} · ${event.start}–${event.end}`,
        })
        previous = event.date
      }
      cursor = addDays(cursor, 1)
    }
  }

  const backdrop = (
    <Link
      href={closeHref}
      aria-label="Cerrar hoja"
      className="fixed inset-0 z-20 bg-foreground/20 md:hidden"
    />
  )
  const panel =
    showDetail && dia ? (
      <div>
        {backdrop}
        <DaySheet
          title={longDate(dia)}
          closeHref={closeHref}
          reserveHref={reserveHref}
          events={dayEvents.map((event) => ({
            id: event.id,
            href: `/prototipo/evento?id=${event.id}`,
            title: event.title,
            detail: `${STATUS_WORD[event.status]} · ${VENUE_WORD[event.venue]} · ${event.start}–${event.end}`,
          }))}
        />
      </div>
    ) : showReservation ? (
      <div>
        {backdrop}
        <NewReservation
          key={dia ?? 'nueva'}
          closeHref={closeHref}
          date={dia ?? ''}
          chooseVenue={chooseVenue}
          defaultVenue={defaultVenue}
        />
      </div>
    ) : null

  return frame(
    <div
      className={
        panel ? 'md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-6' : undefined
      }
    >
      <div>
        {empty ? (
          <section className="mb-4 grid max-w-xl gap-3">
            <h1 className="text-xl font-semibold">Octubre está libre</h1>
            <p>No hay apartados, confirmados ni bloqueos.</p>
            <Link href={reserveHref} className={primaryLink}>
              Nueva reserva
            </Link>
          </section>
        ) : (
          <h1 className="mb-2 text-sm font-semibold">Octubre 2026</h1>
        )}
        <div role="group" aria-label="Vista" className="mb-3 flex gap-2">
          <Link
            href={withQuery(PATH, { ...viewQuery, vista: undefined })}
            aria-current={vista === 'mes' ? 'page' : undefined}
            className={`${toggleLink} ${vista === 'mes' ? 'border-primary-on-page font-semibold text-primary-on-page' : 'border-border bg-card'}`}
          >
            Mes
          </Link>
          <Link
            href={withQuery(PATH, { ...viewQuery, vista: 'agenda' })}
            aria-current={vista === 'agenda' ? 'page' : undefined}
            className={`${toggleLink} ${vista === 'agenda' ? 'border-primary-on-page font-semibold text-primary-on-page' : 'border-border bg-card'}`}
          >
            Agenda
          </Link>
        </div>
        {empty ? null : (
          <form action={PATH} method="get" className="mb-4 flex flex-wrap items-end gap-2">
            {scope.salones ? <input type="hidden" name="salones" value={scope.salones} /> : null}
            {scope.salon ? <input type="hidden" name="salon" value={scope.salon} /> : null}
            {vista === 'agenda' ? <input type="hidden" name="vista" value="agenda" /> : null}
            {dia ? <input type="hidden" name="dia" value={dia} /> : null}
            {reserva ? <input type="hidden" name="reserva" value="1" /> : null}
            <label className="grid gap-1 text-[0.8125rem]">
              <span>Estado</span>
              <select
                name="estado"
                defaultValue={status}
                className="min-h-11 border border-border bg-card px-2 text-base"
              >
                <option value="todos">Todos los estados</option>
                {STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {STATUS_WORD[item]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="min-h-11 border border-border bg-card px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Filtrar
            </button>
          </form>
        )}
        {vista === 'agenda' && empty ? null : vista === 'agenda' ? (
          agenda.length === 0 ? (
            <section className="grid max-w-xl gap-3">
              <h2 className="text-xl font-semibold">Sin ocupaciones en 60 días</h2>
              <p>Hasta el {longDate(agendaEnd)} este filtro no tiene reservas ni bloqueos.</p>
              <Link href={reserveHref} className={primaryLink}>
                Nueva reserva
              </Link>
            </section>
          ) : (
            <AgendaList
              items={agenda}
              note={`Agenda del ${longDate(TODAY)} al ${longDate(agendaEnd)}.`}
            />
          )
        ) : (
          <MonthGrid leadingBlanks={mondayOffset('2026-10-01')} days={days} />
        )}
      </div>
      {panel}
    </div>,
  )
}
