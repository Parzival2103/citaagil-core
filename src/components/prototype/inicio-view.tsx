import Link from 'next/link'
import { applyBps, formatMoney } from '@/lib/money'
import { EVENTS, PAYMENTS, TODAY, NOW, type ProtoEvent, type ProtoStatus } from '@/modules/prototypes/fixtures'
import { octoberKpis, type ProtoVenue } from '@/modules/prototypes/kpis'
import { DateMark } from './date-mark'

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

const VENUE_NAME = { lago: 'Jardín del Lago', roble: 'Salón Roble' } as const
const STATUS_LABEL: Record<ProtoStatus, string> = {
  apartado: 'Apartado',
  confirmado: 'Confirmado',
  realizado: 'Realizado',
  bloqueo: 'Bloqueo',
}

const CITAS = [
  { when: 'Hoy · 16:30', type: 'Degustación', who: 'Sofía Rentería', venue: 'roble', seller: 'Ana Ruiz' },
  { when: 'Mañana · 11:00', type: 'Recorrido', who: 'Familia Mendoza', venue: 'lago', seller: 'Luis Ortega' },
  {
    when: 'Jueves 15 · 18:00',
    type: 'Cierre de contrato',
    who: 'Vega Industrial',
    venue: 'roble',
    seller: 'Ana Ruiz',
  },
  {
    when: 'Sábado 17 · 10:00',
    type: 'Prueba de montaje',
    who: 'García Beltrán',
    venue: 'lago',
    seller: 'Luis Ortega',
  },
  {
    when: 'Lunes 19 · 09:30',
    type: 'Entrega de layout',
    who: 'Comité Vega',
    venue: 'roble',
    seller: 'Ana Ruiz',
  },
] as const

const primaryLink =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const secondaryLink =
  'inline-flex min-h-11 items-center border border-border bg-card px-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

function civil(iso: string): { weekday: string; day: number; month: string; year: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!match) return { weekday: '', day: 0, month: '', year: 0 }
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  const weekday = WEEKDAYS[new Date(Date.UTC(year, monthIndex, day)).getUTCDay()] ?? ''
  return { weekday, day, month: MONTHS[monthIndex] ?? '', year }
}

function longDate(iso: string): string {
  const parts = civil(iso)
  return `${parts.weekday} ${parts.day} de ${parts.month} de ${parts.year}`
}

function paid(eventId: string): bigint {
  let total = 0n
  for (const payment of PAYMENTS) {
    if (payment.eventId === eventId) total += payment.amount
  }
  return total
}

function due(event: ProtoEvent): bigint {
  const left = event.contracted - paid(event.id)
  return left > 0n ? left : 0n
}

function inVenue(eventVenue: ProtoEvent['venue'], venue: ProtoVenue): boolean {
  return venue === 'todos' || eventVenue === venue
}

function upcoming(venue: ProtoVenue): ProtoEvent[] {
  return EVENTS.filter(
    (event) => event.date >= TODAY && event.status !== 'bloqueo' && inVenue(event.venue, venue),
  )
    .slice()
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
}

function toneClass(status: ProtoStatus): string {
  if (status === 'apartado') return 'border-[var(--warning)] text-[var(--warning)]'
  if (status === 'confirmado') return 'border-[var(--info)] text-[var(--info)]'
  if (status === 'realizado') return 'border-[var(--success)] text-[var(--success)]'
  return 'border-muted-foreground text-muted-foreground'
}

function holdNote(hold: string): string {
  const [iso, hm] = hold.split('T')
  const when = iso === TODAY ? 'hoy' : `el ${longDate(iso ?? '')}`
  return hold <= NOW
    ? `El apartado venció ${when} a las ${hm}.`
    : `El apartado vence ${when} a las ${hm}.`
}

function firstFlag(event: ProtoEvent, got: bigint): string | null {
  if (event.status === 'apartado' && event.hold !== null && event.hold <= NOW && got > 0n) {
    return 'Apartado vencido con abono'
  }
  if (event.status === 'confirmado' && got < applyBps(event.contracted, 4000)) {
    return 'Anticipo insuficiente'
  }
  return null
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums md:text-[1.35rem]">
        {value}
      </dd>
    </div>
  )
}

function Figures({
  heading,
  events,
  collected,
  pending,
  expenses,
  commissions,
  expiredHolds,
  deposits,
  net,
}: {
  heading: boolean
  events: number
  collected: bigint
  pending: bigint
  expenses: bigint
  commissions: number
  expiredHolds: number
  deposits: number
  net: bigint
}) {
  return (
    <section>
      {heading ? <h2 className="mb-2 text-sm font-semibold">Octubre</h2> : null}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-4">
        <Figure label="Eventos del mes" value={String(events)} />
        <Figure label="Cobrado del mes" value={formatMoney(collected)} />
        <Figure label="Pendiente del mes" value={formatMoney(pending)} />
        <Figure label="Gastos del mes" value={formatMoney(expenses)} />
      </dl>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-4">
        <Figure label="Comisiones pendientes" value={String(commissions)} />
        <Figure label="Eventos con apartado vencido" value={String(expiredHolds)} />
        <Figure label="Depósitos por regresar" value={String(deposits)} />
        <Figure label="Cobrado − gastos" value={formatMoney(net)} />
      </dl>
    </section>
  )
}

function Loading() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <p className="sr-only">Cargando el inicio</p>
      <div className="h-48 animate-pulse bg-muted motion-reduce:animate-none" />
      <div className="h-28 animate-pulse bg-muted motion-reduce:animate-none" />
      <div className="h-20 animate-pulse bg-muted motion-reduce:animate-none" />
    </div>
  )
}

function ErrorState() {
  return (
    <section className="grid gap-3">
      <h1 className="text-xl font-semibold">No se pudo cargar el inicio</h1>
      <p>Revisa la conexión e inténtalo de nuevo.</p>
      <Link href="/prototipo/inicio" className={`${primaryLink} w-fit`}>
        Reintentar
      </Link>
    </section>
  )
}

function EmptyState() {
  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <h1 className="text-xl font-semibold">Todavía no hay eventos</h1>
        <p>Cuando apartes una fecha, el resumen del mes aparece aquí.</p>
        <Link href="/prototipo/calendario?reserva=1" className={`${primaryLink} w-fit`}>
          Nueva reserva
        </Link>
      </section>
      <Figures
        heading={false}
        events={0}
        collected={0n}
        pending={0n}
        expenses={0n}
        commissions={0}
        expiredHolds={0}
        deposits={0}
        net={0n}
      />
    </div>
  )
}

function Hero({ event }: { event: ProtoEvent }) {
  const parts = civil(event.date)
  const got = paid(event.id)
  const flag = firstFlag(event, got)
  const note = event.hold
    ? holdNote(event.hold)
    : `Anticipo mínimo ${formatMoney(applyBps(event.contracted, 4000))}.`
  return (
    <article className="border border-border bg-card p-4">
      <p className="mb-2 text-sm font-semibold">Próximo evento</p>
      <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-4">
        <DateMark weekday={parts.weekday} day={String(parts.day)} month={parts.month} />
        <div className="min-w-0">
          <p className="text-xl leading-tight font-semibold break-words">{event.title}</p>
          <p className="mt-1.5 text-muted-foreground">
            {event.client} · {VENUE_NAME[event.venue]} · {event.start}–{event.end}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex min-h-7 items-center border px-1.5 text-[0.8125rem] font-semibold ${toneClass(event.status)}`}
            >
              {STATUS_LABEL[event.status]}
            </span>
            {flag ? (
              <span className="border-b border-[var(--warning)] text-[0.8125rem] font-semibold text-[var(--warning)]">
                {flag}
              </span>
            ) : null}
          </p>
        </div>
      </div>
      <div className="my-3 h-[7px] border-y border-foreground" aria-hidden="true" />
      <dl className="grid grid-cols-3 gap-3">
        <div className="min-w-0">
          <dt className="text-[0.8125rem] text-muted-foreground">Contratado</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{formatMoney(event.contracted)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[0.8125rem] text-muted-foreground">Cobrado</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{formatMoney(got)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[0.8125rem] text-muted-foreground">Pendiente</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{formatMoney(due(event))}</dd>
        </div>
      </dl>
      <p className="mt-3">{note}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/prototipo/evento?id=${event.id}`} className={primaryLink}>
          Abrir evento
        </Link>
        <Link href="/prototipo/calendario?reserva=1" className={secondaryLink}>
          Nueva reserva
        </Link>
      </div>
    </article>
  )
}

function Content({ venue }: { venue: ProtoVenue }) {
  const kpis = octoberKpis(venue)
  const next = upcoming(venue).slice(0, 5)
  const hero = next[0]
  const citas = CITAS.filter((cita) => venue === 'todos' || cita.venue === venue).slice(0, 5)
  return (
    <div className="grid gap-6">
      {hero ? (
        <Hero event={hero} />
      ) : (
        <section className="border border-border bg-card p-4">
          <h1 className="text-xl font-semibold">Sin eventos próximos</h1>
          <p className="mt-2">En este salón no hay reservas a la vista.</p>
          <Link href="/prototipo/calendario?reserva=1" className={`${primaryLink} mt-4`}>
            Nueva reserva
          </Link>
        </section>
      )}
      <Figures
        heading
        events={kpis.events}
        collected={kpis.collected}
        pending={kpis.pending}
        expenses={kpis.expenses}
        commissions={kpis.commissions}
        expiredHolds={kpis.expiredHolds}
        deposits={kpis.depositsToReturn}
        net={kpis.net}
      />
      <div className="grid gap-6 md:grid-cols-2 md:gap-8">
        <section>
          <h2 className="mb-1 text-sm font-semibold">Próximas citas · {citas.length}</h2>
          <ul>
            {citas.length === 0 ? (
              <li className="border-t border-border py-3">No hay citas en este salón.</li>
            ) : (
              citas.map((cita) => (
                <li key={`${cita.when}-${cita.who}`} className="border-t border-border py-3">
                  <p className="font-semibold break-words">
                    {cita.type} · {cita.who}
                  </p>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {cita.when} · {VENUE_NAME[cita.venue]} · {cita.seller}
                  </p>
                </li>
              ))
            )}
          </ul>
        </section>
        <section>
          <h2 className="mb-1 text-sm font-semibold">Próximos eventos · {next.length}</h2>
          <ul>
            {next.map((event) => (
              <li key={event.id} className="border-t border-border">
                <Link
                  href={`/prototipo/evento?id=${event.id}`}
                  className="block min-h-11 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="block font-semibold break-words">{event.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {longDate(event.date)} · {VENUE_NAME[event.venue]} · {STATUS_LABEL[event.status]}{' '}
                    · pendiente {formatMoney(due(event))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

export function InicioView({ venue, estado }: { venue: ProtoVenue; estado?: string }) {
  if (estado === 'carga') return <Loading />
  if (estado === 'error') return <ErrorState />
  if (estado === 'vacio') return <EmptyState />
  return <Content venue={venue} />
}
