'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ValidationError } from '@/lib/errors'
import { applyBps, formatMoney, parseMoney } from '@/lib/money'
import { balanceAfter, eventBalance } from '@/modules/prototypes/balance'
import {
  EVENTS,
  PAYMENTS,
  TODAY,
  type ProtoEvent,
  type ProtoPayment,
  type ProtoStatus,
} from '@/modules/prototypes/fixtures'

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
const STATUS_WORD: Record<ProtoStatus, string> = {
  apartado: 'Apartado',
  confirmado: 'Confirmado',
  realizado: 'Realizado',
  bloqueo: 'Bloqueo',
}
const STATUS_CLASS: Record<ProtoStatus, string> = {
  apartado: 'border-warning text-warning',
  confirmado: 'border-info text-info',
  realizado: 'border-success text-success',
  bloqueo: 'border-muted-foreground text-muted-foreground',
}

const TABS = [
  { id: 'datos', label: 'Datos' },
  { id: 'precio', label: 'Precio' },
  { id: 'pagos', label: 'Pagos' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'historial', label: 'Historial' },
] as const

type TabId = (typeof TABS)[number]['id']

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-100'
const primaryLink =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

const PENDING_NOTE =
  'Todavía no hay confirmación del servidor. El saldo de arriba no cambia hasta entonces.'
const HISTORY_NOTE =
  'El historial completo llega con la bitácora. Aquí solo se ve el orden de los hechos ya cargados.'
const ZONE = 'America/Tijuana, congelada en el evento'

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

function shortDate(iso: string): string {
  const parts = civil(iso)
  return `${parts.day} ${parts.month.slice(0, 3)}`
}

function holdWhen(hold: string): string {
  const [iso, time] = hold.split('T')
  return `${longDate(iso ?? '')} a las ${time ?? ''}`
}

function readTyped(text: string): bigint | null {
  try {
    return parseMoney(text)
  } catch (error) {
    if (error instanceof ValidationError) return null
    throw error
  }
}

function findEvent(eventId: string): ProtoEvent | undefined {
  return EVENTS.find((item) => item.id === eventId) ?? EVENTS.find((item) => item.id === 'e3')
}

function priceLines(event: ProtoEvent): { label: string; amount: bigint }[] {
  if (event.id === 'e3') {
    return [
      { label: 'Paquete jardín 180 personas', amount: 17640000n },
      { label: 'Mesa de dulces', amount: 1800000n },
      { label: 'Descuento', amount: -800000n },
    ]
  }
  return [{ label: event.title, amount: event.contracted }]
}

function Loading() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <p className="sr-only">Cargando el evento</p>
      <div className="h-48 animate-pulse bg-muted motion-reduce:animate-none" />
      <div className="h-11 animate-pulse bg-muted motion-reduce:animate-none" />
      <div className="h-28 animate-pulse bg-muted motion-reduce:animate-none" />
    </div>
  )
}

function ErrorState({ eventId }: { eventId: string }) {
  return (
    <section className="grid max-w-xl gap-3">
      <h1 className="text-xl font-semibold">No se pudo cargar el evento</h1>
      <p>Revisa la conexión e inténtalo de nuevo.</p>
      <Link href={`/prototipo/evento?id=${eventId}`} className={`${primaryLink} w-fit`}>
        Reintentar
      </Link>
    </section>
  )
}

function Amount({ label, value }: { label: string; value: bigint }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-semibold whitespace-nowrap tabular-nums">{formatMoney(value)}</dd>
    </div>
  )
}

function Header({
  event,
  contracted,
  collected,
  pending,
  credit,
}: {
  event: ProtoEvent
  contracted: bigint
  collected: bigint
  pending: bigint
  credit: bigint
}) {
  return (
    <header className="mb-4 grid gap-2">
      <Link
        href="/prototipo/calendario"
        className="inline-flex min-h-11 w-fit items-center font-semibold text-primary-on-page focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Volver
      </Link>
      <p style={{ fontFamily: 'system-ui' }}>{longDate(event.date)}</p>
      <h1 className="text-xl font-semibold" style={{ overflowWrap: 'anywhere' }}>
        {event.client}
      </h1>
      <p>{VENUE_NAME[event.venue]}</p>
      <p className="tabular-nums">
        {event.start}–{event.end}
      </p>
      <p>{event.seller}</p>
      <p>
        <span
          className={`inline-flex min-h-7 items-center border px-1.5 text-[0.8125rem] font-semibold ${STATUS_CLASS[event.status]}`}
        >
          {STATUS_WORD[event.status]}
        </span>
      </p>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Amount label="Contratado" value={contracted} />
        <Amount label="Cobrado" value={collected} />
        <Amount label="Pendiente" value={pending} />
        <Amount label="Saldo a favor" value={credit} />
      </dl>
    </header>
  )
}

function AbonoForm({ pending, credit }: { pending: bigint; credit: bigint }) {
  const [text, setText] = useState('')
  const [registering, setRegistering] = useState(false)
  const after = balanceAfter(pending, credit, readTyped(text))

  return (
    <form
      className="mt-6 grid max-w-md gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        setRegistering(true)
      }}
    >
      <h2 className="text-sm font-semibold">Registrar abono</h2>
      <label className="grid gap-1">
        <span>Importe</span>
        <input
          name="importe"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1">
        <span>Método</span>
        <select name="metodo" defaultValue="Efectivo" className={fieldClass}>
          <option>Efectivo</option>
          <option>Transferencia</option>
          <option>Otro</option>
        </select>
      </label>
      <label className="grid gap-1">
        <span>Fecha efectiva</span>
        <input name="fecha" type="date" defaultValue={TODAY} className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Referencia</span>
        <input name="referencia" type="text" autoComplete="off" className={fieldClass} />
      </label>
      <p aria-live="polite">
        Saldo después de este abono: pendiente {formatMoney(after.pending)} · a favor{' '}
        {formatMoney(after.credit)}
      </p>
      <button type="submit" className={`${primaryButton} w-fit`} disabled={registering}>
        {registering ? 'Registrando…' : 'Registrar abono'}
      </button>
      {registering ? <p>{PENDING_NOTE}</p> : null}
    </form>
  )
}

function Payments({
  payments,
  showForm,
  pending,
  credit,
}: {
  payments: ProtoPayment[]
  showForm: boolean
  pending: bigint
  credit: bigint
}) {
  return (
    <div>
      {payments.length === 0 ? (
        <p>Todavía no hay abonos</p>
      ) : (
        <ul>
          {payments.map((payment) => (
            <li key={`${payment.date}-${payment.ref}`} className="border-t border-border py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold">{payment.concept}</p>
                <p className="whitespace-nowrap tabular-nums">{formatMoney(payment.amount)}</p>
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {shortDate(payment.date)} · {payment.method} · {payment.ref} · {payment.receipt}
              </p>
            </li>
          ))}
        </ul>
      )}
      {showForm ? <AbonoForm pending={pending} credit={credit} /> : null}
    </div>
  )
}

function Price({ event }: { event: ProtoEvent }) {
  return (
    <div>
      <ul>
        {priceLines(event).map((line) => (
          <li
            key={line.label}
            className="flex items-baseline justify-between gap-3 border-t border-border py-3"
          >
            <span className="min-w-0" style={{ overflowWrap: 'anywhere' }}>
              {line.label}
            </span>
            <span className="whitespace-nowrap tabular-nums">{formatMoney(line.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3">
        Anticipo mínimo 40 % · {formatMoney(applyBps(event.contracted, 4000))}.
      </p>
    </div>
  )
}

function Data({ event }: { event: ProtoEvent }) {
  return (
    <dl className="grid gap-3">
      <div>
        <dt className="text-[0.8125rem] text-muted-foreground">Teléfono</dt>
        <dd>{event.phone.trim() ? event.phone : 'Sin teléfono'}</dd>
      </div>
      <div>
        <dt className="text-[0.8125rem] text-muted-foreground">Invitados</dt>
        <dd className="tabular-nums">{event.guests}</dd>
      </div>
      <div>
        <dt className="text-[0.8125rem] text-muted-foreground">Zona</dt>
        <dd>{ZONE}</dd>
      </div>
      {event.hold ? (
        <div>
          <dt className="text-[0.8125rem] text-muted-foreground">Apartado</dt>
          <dd>{holdWhen(event.hold)}</dd>
        </div>
      ) : null}
    </dl>
  )
}

function Documents({ eventId, payments }: { eventId: string; payments: ProtoPayment[] }) {
  const [retried, setRetried] = useState(false)
  if (eventId !== 'e3') {
    return payments.length === 0 ? (
      <div className="grid gap-2">
        <p>Todavía no hay documentos</p>
        <p>El recibo aparece cuando un abono queda confirmado.</p>
      </div>
    ) : (
      <ul>
        {payments.map((payment) => (
          <li key={`${payment.date}-${payment.ref}`} className="border-t border-border py-3">
            {shortDate(payment.date)} · {payment.receipt}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <div className="grid gap-4">
      <section className="grid gap-2">
        <h2 className="text-sm font-semibold">Contrato</h2>
        <p>No se pudo generar</p>
        <button type="button" className={`${primaryButton} w-fit`} onClick={() => setRetried(true)}>
          Reintentar
        </button>
        {retried ? <p>Reintento pedido. El contrato sigue sin confirmarse.</p> : null}
      </section>
      <section className="grid gap-2">
        <h2 className="text-sm font-semibold">Estado de cuenta</h2>
        <p>Listo</p>
      </section>
      <section className="grid gap-2">
        <h2 className="text-sm font-semibold">Recibos</h2>
        {payments.length === 0 ? (
          <p>Todavía no hay abonos</p>
        ) : (
          <ul>
            {payments.map((payment) => (
              <li key={`${payment.date}-${payment.ref}`} className="border-t border-border py-3">
                {payment.concept} · {payment.receipt}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function History({ event, payments }: { event: ProtoEvent; payments: ProtoPayment[] }) {
  return (
    <ul>
      <li className="border-t border-border py-3">
        <p className="font-semibold">{event.seller} abrió el evento</p>
        <p className="mt-1 text-sm text-muted-foreground">{HISTORY_NOTE}</p>
      </li>
      {payments.map((payment) => (
        <li key={`${payment.date}-${payment.ref}`} className="border-t border-border py-3">
          <p className="font-semibold">{payment.concept}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {shortDate(payment.date)} · {payment.method} · {payment.ref}
          </p>
          <p className="mt-0.5 whitespace-nowrap tabular-nums">{formatMoney(payment.amount)}</p>
        </li>
      ))}
    </ul>
  )
}

export function EventView({ eventId, estado }: { eventId: string; estado?: string }) {
  const [tab, setTab] = useState<TabId>('pagos')
  const event = findEvent(eventId)
  if (!event) return null
  if (estado === 'carga') return <Loading />
  if (estado === 'error') return <ErrorState eventId={event.id} />

  const balance = eventBalance(event.id)
  const shown =
    estado === 'vacio'
      ? { contracted: event.contracted, collected: 0n, pending: event.contracted, credit: 0n }
      : balance
  const payments =
    estado === 'vacio' ? [] : PAYMENTS.filter((payment) => payment.eventId === event.id)

  return (
    <div>
      <Header
        event={event}
        contracted={shown.contracted}
        collected={shown.collected}
        pending={shown.pending}
        credit={shown.credit}
      />
      <div
        role="tablist"
        aria-label="Secciones del evento"
        className="sticky top-0 z-10 -mx-4 flex flex-wrap bg-background px-4 md:-mx-8 md:px-8"
      >
        {TABS.map((item) => {
          const selected = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`tab-${item.id}`}
              aria-selected={selected}
              aria-controls={`panel-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-11 items-center border-b-2 px-3 whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                selected
                  ? 'border-primary-on-page font-semibold text-primary-on-page'
                  : 'border-transparent'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      <div
        role="tabpanel"
        id={`panel-${tab}`}
        aria-labelledby={`tab-${tab}`}
        className="min-h-[70vh] pt-4"
      >
        {tab === 'pagos' ? (
          <Payments
            payments={payments}
            showForm={event.status !== 'bloqueo'}
            pending={shown.pending}
            credit={shown.credit}
          />
        ) : null}
        {tab === 'precio' ? <Price event={event} /> : null}
        {tab === 'datos' ? <Data event={event} /> : null}
        {tab === 'documentos' ? <Documents eventId={event.id} payments={payments} /> : null}
        {tab === 'historial' ? <History event={event} payments={payments} /> : null}
      </div>
    </div>
  )
}
