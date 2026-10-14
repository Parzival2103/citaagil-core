'use client'

import { useState } from 'react'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import {
  addLineAction,
  cancelEventAction,
  changeSellerAction,
  removeLineAction,
  updateNonMonetaryAction,
} from './actions'

const TABS = [
  { id: 'datos', label: 'Datos' },
  { id: 'precio', label: 'Precio' },
  { id: 'pagos', label: 'Pagos' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'historial', label: 'Historial' },
] as const
type TabId = (typeof TABS)[number]['id']

/** Igual mapeo que `src/modules/prototypes/status.ts` usaba para los prototipos de V0.5
 * (utilidades Tailwind nombradas, no valores arbitrarios) — V1 define el suyo porque ese
 * módulo es solo para `/prototipo/*` con fixtures, no para datos reales. */
const STATUS_PAINT: Record<string, { label: string; border: string; text: string }> = {
  DRAFT: { label: 'Borrador', border: 'border-muted-foreground', text: 'text-muted-foreground' },
  QUOTED: { label: 'Cotizado', border: 'border-info', text: 'text-info' },
  CANCELLED: { label: 'Cancelado', border: 'border-destructive', text: 'text-destructive' },
}

const ACTION_LABEL: Record<string, string> = {
  'event.createDraft': 'Creado como borrador',
  'event.addLine': 'Línea agregada',
  'event.removeLine': 'Línea quitada',
  'event.updateNonMonetary': 'Datos actualizados',
  'event.changeSeller': 'Vendedor cambiado',
  'event.cancel': 'Evento cancelado',
}

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'

type Line = { id: string; description: string; quantity: number; amount: string }
type EventDetail = {
  id: string
  status: string
  eventDate: string
  attendees: number | null
  type: string | null
  notes: string | null
  customer: { name: string }
  venue: { name: string }
  seller: { id: string; name: string }
  lines: Line[]
}
type CatalogOption = { id: string; name: string; price: string }
type SellerOption = { id: string; name: string }
type HistoryRow = {
  id: string
  atLabel: string
  action: string
  actorName: string
  reason: string | null
}

function Soon() {
  return <p className="text-muted-foreground">Disponible en una próxima entrega.</p>
}

function Data({ event }: { event: EventDetail }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      action={async (fd) => {
        setPending(true)
        setError(null)
        const result = await updateNonMonetaryAction(event.id, fd)
        setPending(false)
        if (!result.ok) setError(result.error.message)
      }}
      className="grid max-w-md gap-3"
    >
      <label className="grid gap-1">
        <span>Fecha de interés</span>
        <input
          name="interestDate"
          type="date"
          defaultValue={event.eventDate}
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1">
        <span>Asistentes</span>
        <input
          name="attendees"
          type="number"
          min={0}
          defaultValue={event.attendees ?? ''}
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1">
        <span>Tipo</span>
        <input name="type" defaultValue={event.type ?? ''} className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Notas</span>
        <textarea
          name="notes"
          defaultValue={event.notes ?? ''}
          className={`${fieldClass} min-h-24`}
        />
      </label>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <button type="submit" className={`${primaryButton} w-fit`} disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar datos'}
      </button>
    </form>
  )
}

function Price({
  event,
  packages,
  services,
  canFreePrice,
}: {
  event: EventDetail
  packages: CatalogOption[]
  services: CatalogOption[]
  canFreePrice: boolean
}) {
  const [kind, setKind] = useState<'PACKAGE' | 'SERVICE' | 'BASE' | 'DISCOUNT'>('PACKAGE')
  const [pending, setPending] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const contracted = event.lines.reduce((sum, l) => sum + BigInt(l.amount), 0n)
  const noCatalogAtAll = packages.length === 0 && services.length === 0
  const noOptionsForKind =
    (kind === 'PACKAGE' && packages.length === 0) || (kind === 'SERVICE' && services.length === 0)

  async function handleRemove(lineId: string) {
    setRemoveError(null)
    setRemovingId(lineId)
    const result = await removeLineAction(event.id, lineId)
    setRemovingId(null)
    if (!result.ok) setRemoveError(result.error.message)
  }

  return (
    <div>
      <ul>
        {event.lines.map((line) => (
          <li
            key={line.id}
            className="flex items-center justify-between gap-3 border-t border-border py-3"
          >
            <span>
              {line.description} {line.quantity > 1 ? `× ${line.quantity}` : ''}
            </span>
            <span className="flex items-center gap-3">
              <span className="whitespace-nowrap tabular-nums">
                {formatMoney(BigInt(line.amount))}
              </span>
              <button
                type="button"
                className="inline-flex min-h-11 items-center px-2 text-sm text-destructive underline disabled:opacity-100"
                onClick={() => handleRemove(line.id)}
                disabled={removingId !== null}
              >
                {removingId === line.id ? 'Quitando…' : 'Quitar'}
              </button>
            </span>
          </li>
        ))}
        {event.lines.length === 0 ? (
          <li className="py-3 text-muted-foreground">Sin líneas todavía</li>
        ) : null}
      </ul>
      {removeError ? (
        <p role="alert" className="mt-2 text-destructive">
          {removeError}
        </p>
      ) : null}
      <p className="mt-2 font-semibold">Contratado: {formatMoney(contracted)}</p>

      {noCatalogAtAll ? (
        <p className="mt-4 text-muted-foreground">El catálogo aún no tiene precios.</p>
      ) : null}

      <form
        action={async (fd) => {
          setPending(true)
          setAddError(null)
          fd.set('kind', kind)
          const result = await addLineAction(event.id, fd)
          setPending(false)
          if (!result.ok) setAddError(result.error.message)
        }}
        className="mt-4 grid max-w-md gap-3"
      >
        <label className="grid gap-1">
          <span>Tipo de línea</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            className={fieldClass}
          >
            <option value="PACKAGE">Paquete del catálogo</option>
            <option value="SERVICE">Servicio del catálogo</option>
            {canFreePrice ? <option value="BASE">Importe libre</option> : null}
            <option value="DISCOUNT">Descuento</option>
          </select>
        </label>
        {kind === 'PACKAGE' && packages.length > 0 ? (
          <label className="grid gap-1">
            <span>Paquete</span>
            <select name="sourceId" className={fieldClass}>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {formatMoney(BigInt(p.price))}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {kind === 'SERVICE' && services.length > 0 ? (
          <label className="grid gap-1">
            <span>Servicio</span>
            <select name="sourceId" className={fieldClass}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {formatMoney(BigInt(s.price))}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {noOptionsForKind ? (
          <p className="text-muted-foreground">El catálogo aún no tiene precios.</p>
        ) : null}
        {(kind === 'PACKAGE' || kind === 'SERVICE' || kind === 'BASE') && !noOptionsForKind ? (
          <label className="grid gap-1">
            <span>Cantidad</span>
            <input name="quantity" type="number" min={1} defaultValue={1} className={fieldClass} />
          </label>
        ) : null}
        {kind === 'BASE' || kind === 'DISCOUNT' ? (
          <label className="grid gap-1">
            <span>Descripción</span>
            <input name="description" required className={fieldClass} />
          </label>
        ) : null}
        {kind === 'BASE' ? (
          <label className="grid gap-1">
            <span>Importe unitario</span>
            <input name="unitAmount" required inputMode="decimal" className={fieldClass} />
          </label>
        ) : null}
        {kind === 'DISCOUNT' ? (
          <label className="grid gap-1">
            <span>Importe (negativo)</span>
            <input
              name="amount"
              required
              inputMode="decimal"
              placeholder="-500.00"
              className={fieldClass}
            />
          </label>
        ) : null}
        {addError ? (
          <p role="alert" className="text-destructive">
            {addError}
          </p>
        ) : null}
        <button
          type="submit"
          className={`${primaryButton} w-fit`}
          disabled={pending || noOptionsForKind}
        >
          {pending ? 'Agregando…' : 'Agregar línea'}
        </button>
      </form>
    </div>
  )
}

function History({ rows }: { rows: HistoryRow[] }) {
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">
        Orden de los hechos registrados para este evento.
      </p>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Sin hechos registrados.</p>
      ) : (
        <ul>
          {rows.map((row) => (
            <li key={row.id} className="border-t border-border py-3">
              <p className="text-sm text-muted-foreground">{row.atLabel}</p>
              <p>
                {ACTION_LABEL[row.action] ?? row.action} · {row.actorName}
              </p>
              {row.reason ? <p>Motivo: {row.reason}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ChangeSellerForm({
  eventId,
  sellers,
  currentSellerId,
}: {
  eventId: string
  sellers: SellerOption[]
  currentSellerId: string
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      action={async (fd) => {
        setPending(true)
        setError(null)
        const result = await changeSellerAction(eventId, fd)
        setPending(false)
        if (!result.ok) setError(result.error.message)
      }}
      className="mt-6 grid max-w-md gap-2 border-t border-border pt-4"
    >
      <h2 className="text-sm font-semibold">Cambiar vendedor</h2>
      <label className="grid gap-1">
        <span>Vendedor</span>
        <select name="sellerId" defaultValue={currentSellerId} className={fieldClass}>
          {sellers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        <span>Motivo</span>
        <input name="reason" required className={fieldClass} />
      </label>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <button type="submit" className={`${primaryButton} w-fit`} disabled={pending}>
        {pending ? 'Guardando…' : 'Cambiar vendedor'}
      </button>
    </form>
  )
}

function CancelForm({ eventId }: { eventId: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      action={async (fd) => {
        setPending(true)
        setError(null)
        const result = await cancelEventAction(eventId, fd)
        setPending(false)
        if (!result.ok) setError(result.error.message)
      }}
      className="mt-6 grid max-w-md gap-2 border-t border-border pt-4"
    >
      <label className="grid gap-1">
        <span>Motivo de cancelación</span>
        <input name="reason" required className={fieldClass} />
      </label>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        className="inline-flex min-h-11 w-fit items-center border border-destructive px-3.5 text-destructive disabled:opacity-100"
        disabled={pending}
      >
        {pending ? 'Cancelando…' : 'Cancelar evento'}
      </button>
    </form>
  )
}

export function EventDetailView({
  event,
  packages,
  services,
  sellers,
  role,
  history,
}: {
  event: EventDetail
  packages: CatalogOption[]
  services: CatalogOption[]
  sellers: SellerOption[]
  role: 'OWNER' | 'ADMIN' | 'SELLER'
  history: HistoryRow[]
}) {
  const [tab, setTab] = useState<TabId>('datos')
  const sum = event.lines.reduce((s, l) => s + BigInt(l.amount), 0n)
  const credit = sum < 0n ? -sum : 0n
  const pending = event.status !== 'CANCELLED' && sum > 0n ? sum : 0n
  const canManage = role !== 'SELLER'
  const statusPaint = STATUS_PAINT[event.status] ?? {
    label: event.status,
    border: 'border-muted-foreground',
    text: 'text-muted-foreground',
  }

  return (
    <div>
      <header className="mb-4 grid gap-2">
        <p style={{ fontFamily: 'system-ui' }}>{formatLongDate(event.eventDate as LocalDate)}</p>
        <h1 className="text-xl font-semibold" style={{ overflowWrap: 'anywhere' }}>
          {event.customer.name}
        </h1>
        <p>{event.venue.name}</p>
        <p>{event.seller.name}</p>
        <p>
          <span
            className={`inline-flex min-h-7 items-center border px-1.5 text-[0.8125rem] font-semibold ${statusPaint.border} ${statusPaint.text}`}
          >
            {statusPaint.label}
          </span>
        </p>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Contratado</dt>
            <dd className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(sum)}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Cobrado</dt>
            <dd className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(0n)}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Pendiente</dt>
            <dd className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(pending)}</dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Saldo a favor</dt>
            <dd className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(credit)}</dd>
          </div>
        </dl>
      </header>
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
              aria-selected={selected}
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-11 items-center border-b-2 px-3 whitespace-nowrap ${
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
      <div role="tabpanel" className="min-h-[50vh] pt-4">
        {tab === 'datos' ? (
          <Data
            key={`${event.eventDate}\0${event.attendees ?? ''}\0${event.type ?? ''}\0${event.notes ?? ''}`}
            event={event}
          />
        ) : null}
        {tab === 'precio' ? (
          <Price event={event} packages={packages} services={services} canFreePrice={canManage} />
        ) : null}
        {tab === 'pagos' ? <Soon /> : null}
        {tab === 'documentos' ? <Soon /> : null}
        {tab === 'historial' ? <History rows={history} /> : null}
      </div>
      {canManage ? (
        <>
          <ChangeSellerForm
            key={event.seller.id}
            eventId={event.id}
            sellers={sellers}
            currentSellerId={event.seller.id}
          />
          {event.status !== 'CANCELLED' ? <CancelForm eventId={event.id} /> : null}
        </>
      ) : null}
    </div>
  )
}
