'use client'

import { useRef, useState } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import {
  addLineAction,
  changeSellerAction,
  removeLineAction,
  updateNonMonetaryAction,
} from './actions'
import {
  PaymentsTab,
  type AvailabilityView,
  type DocumentsView,
  type MoneyView,
  type PaymentView,
} from './payments-tab'
import { DocumentsTab, type DocumentsTabView } from './documents-tab'
import { CancelForm, SchedulingActions, type VenueOption } from './scheduling-actions'

const TABS = [
  { id: 'datos', label: 'Datos' },
  { id: 'precio', label: 'Precio' },
  { id: 'pagos', label: 'Pagos' },
  { id: 'documentos', label: 'Documentos' },
  { id: 'historial', label: 'Historial' },
] as const
type TabId = (typeof TABS)[number]['id']

const ACTION_LABEL: Record<string, string> = {
  'event.createDraft': 'Creado como borrador',
  'event.addLine': 'Línea agregada',
  'event.removeLine': 'Línea quitada',
  'event.updateNonMonetary': 'Datos actualizados',
  'event.changeSeller': 'Vendedor cambiado',
  'event.cancel': 'Evento cancelado',
  'event.hold': 'Fecha apartada',
  'event.expire': 'Apartado vencido',
  'event.confirmWithoutDeposit': 'Confirmado sin anticipo',
  'event.extendHold': 'Apartado extendido',
  'event.reschedule': 'Reprogramado',
  'event.complete': 'Marcado como realizado',
  'event.confirm': 'Confirmado por anticipo',
  'payment.register': 'Abono registrado',
  'payment.reverse': 'Abono anulado',
  'refund.register': 'Devolución registrada',
  'refund.void': 'Devolución anulada',
}

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'

type Line = { id: string; description: string; quantity: number; amount: string }
type EventDetail = {
  id: string
  status: EventStatus
  eventDate: string
  startLocal: string | null
  endLocal: string | null
  endsNextDay: boolean
  attendees: number | null
  type: string | null
  notes: string | null
  cancellationChargeAmount: string | null
  holdExpiresLabel: string | null
  occupancyLabel: string | null
  customer: { name: string }
  venue: { id: string; name: string; occupancyMode: VenueOption['occupancyMode'] }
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

function Data({ event, fields }: { event: EventDetail; fields: { date: boolean; type: boolean } }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        setPending(true)
        setError(null)
        void updateNonMonetaryAction(event.id, fd)
          .then((result) => {
            if (!result.ok) setError(result.error.message)
          })
          .catch(() => setError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.'))
          .finally(() => setPending(false))
      }}
      className="grid max-w-md gap-3"
    >
      {fields.date ? (
        <label className="grid gap-1">
          <span>Fecha de interés</span>
          <input
            name="interestDate"
            type="date"
            defaultValue={event.eventDate}
            className={fieldClass}
          />
        </label>
      ) : null}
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
      {fields.type ? (
        <label className="grid gap-1">
          <span>Tipo</span>
          <input name="type" defaultValue={event.type ?? ''} className={fieldClass} />
        </label>
      ) : null}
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

function DataSummary({ event }: { event: EventDetail }) {
  return (
    <div className="grid max-w-md gap-3">
      <dl className="grid gap-3">
        <div>
          <dt className="text-[0.8125rem] text-muted-foreground">Fecha</dt>
          <dd>{formatLongDate(event.eventDate as LocalDate)}</dd>
        </div>
        {event.startLocal && event.endLocal ? (
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Horario</dt>
            <dd>
              {event.startLocal} a {event.endLocal}
              {event.endsNextDay ? ' del día siguiente' : ''}
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="text-[0.8125rem] text-muted-foreground">Asistentes</dt>
          <dd>{event.attendees ?? 'Sin dato'}</dd>
        </div>
        <div>
          <dt className="text-[0.8125rem] text-muted-foreground">Tipo</dt>
          <dd className="break-words">{event.type ?? 'Sin dato'}</dd>
        </div>
        <div>
          <dt className="text-[0.8125rem] text-muted-foreground">Notas</dt>
          <dd className="break-words whitespace-pre-wrap">{event.notes ?? 'Sin notas'}</dd>
        </div>
      </dl>
      <p className="text-sm text-muted-foreground">
        Los datos se editan mientras el evento es borrador o cotización. Para cambiar fecha u
        horario de un apartado o confirmado se usa Reprogramar.
      </p>
    </div>
  )
}

function Price({
  event,
  packages,
  services,
  canFreePrice,
  editable,
  canRemove,
  catalogOnly,
  reasonRequired,
  lockedMessage,
}: {
  event: EventDetail
  packages: CatalogOption[]
  services: CatalogOption[]
  canFreePrice: boolean
  editable: boolean
  canRemove: boolean
  catalogOnly: boolean
  reasonRequired: boolean
  lockedMessage: string | null
}) {
  const [kind, setKind] = useState<'PACKAGE' | 'SERVICE' | 'BASE' | 'DISCOUNT'>('PACKAGE')
  const [pending, setPending] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const addKeyRef = useRef<string | null>(null)
  /** Una clave por línea a quitar; se conserva si falla y se borra al tener éxito (Task 7). */
  const removeKeys = useRef(new Map<string, string>())
  const contracted = event.lines.reduce((sum, l) => sum + BigInt(l.amount), 0n)
  const noCatalogAtAll = packages.length === 0 && services.length === 0
  const noOptionsForKind =
    (kind === 'PACKAGE' && packages.length === 0) || (kind === 'SERVICE' && services.length === 0)

  async function handleRemove(lineId: string) {
    setRemoveError(null)
    setRemovingId(lineId)
    const key = removeKeys.current.get(lineId) ?? crypto.randomUUID()
    removeKeys.current.set(lineId, key)
    try {
      const result = await removeLineAction(
        event.id,
        lineId,
        key,
        reasonRequired ? reason : undefined,
      )
      if (result.ok) {
        removeKeys.current.delete(lineId)
        setReason('')
      } else {
        setRemoveError(result.error.message)
      }
    } catch {
      setRemoveError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div>
      {lockedMessage ? <p className="mb-3 text-muted-foreground">{lockedMessage}</p> : null}
      {editable && reasonRequired ? (
        <label className="mb-3 grid max-w-md gap-1">
          <span>Motivo del cambio</span>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            className={fieldClass}
          />
          <span className="text-sm text-muted-foreground">
            El evento ya tiene abonos o está confirmado: todo cambio de precio queda auditado con su
            motivo.
          </span>
        </label>
      ) : null}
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
              {canRemove ? (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center px-2 text-sm text-destructive underline disabled:opacity-100"
                  onClick={() => handleRemove(line.id)}
                  disabled={removingId !== null}
                >
                  {removingId === line.id ? 'Quitando…' : 'Quitar'}
                </button>
              ) : null}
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

      {editable && noCatalogAtAll ? (
        <p className="mt-4 text-muted-foreground">El catálogo aún no tiene precios.</p>
      ) : null}

      {editable && !canRemove ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Puedes agregar paquetes y servicios del catálogo. Quitar una línea la hace un administrador,
          con motivo.
        </p>
      ) : null}

      {editable ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const fd = new FormData(form)
            fd.set('kind', kind)
            if (reasonRequired) fd.set('reason', reason)
            // §5.5 (Task 7): la clave se crea en el primer envío y se conserva ante error o fallo de
            // red; solo un éxito la renueva.
            addKeyRef.current ??= crypto.randomUUID()
            fd.set('idempotencyKey', addKeyRef.current)
            setPending(true)
            setAddError(null)
            void addLineAction(event.id, fd)
              .then((result) => {
                if (result.ok) {
                  addKeyRef.current = null
                  form.reset()
                  setReason('')
                } else {
                  setAddError(result.error.message)
                }
              })
              .catch(() =>
                setAddError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.'),
              )
              .finally(() => setPending(false))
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
              {canFreePrice && !catalogOnly ? <option value="BASE">Importe libre</option> : null}
              {catalogOnly ? null : <option value="DISCOUNT">Descuento</option>}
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
              <input
                name="quantity"
                type="number"
                min={1}
                defaultValue={1}
                className={fieldClass}
              />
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
      ) : null}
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

const CANCELLABLE = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED']
/** §4.3: mismo tramo que `SELLER_CHANGE_STATUSES` en el servicio. No se ofrece fuera de él. */
const SELLER_CHANGEABLE = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED']

export function EventDetailView({
  event,
  packages,
  services,
  sellers,
  role,
  history,
  canHold,
  canComplete,
  venues,
  money,
  payments,
  documents,
  documentsTab,
  availability,
  canBackdate,
  canReverse,
  canRefund,
  refundAllowed,
  overBase,
  today,
  pricePolicy,
  dataFields,
}: {
  event: EventDetail
  packages: CatalogOption[]
  services: CatalogOption[]
  sellers: SellerOption[]
  role: 'OWNER' | 'ADMIN' | 'SELLER'
  history: HistoryRow[]
  canHold: boolean
  canComplete: boolean
  venues: VenueOption[]
  money: MoneyView
  payments: PaymentView[]
  documents: DocumentsView
  documentsTab: DocumentsTabView
  availability: AvailabilityView
  canBackdate: boolean
  canReverse: boolean
  canRefund: boolean
  refundAllowed: boolean
  overBase: boolean
  today: string
  pricePolicy: {
    editable: boolean
    canRemove: boolean
    catalogOnly: boolean
    reasonRequired: boolean
    message: string | null
  }
  dataFields: { editable: boolean; date: boolean; type: boolean }
}) {
  const [tab, setTab] = useState<TabId>('datos')
  const visibleTabs = documents.enabled ? TABS : TABS.filter((t) => t.id !== 'documentos')
  // I-04: el saldo viene del servidor (`paymentsQueries.forEvent`); aquí solo se formatea.
  const contracted = BigInt(money.contracted)
  const showSettle =
    (event.status === 'HOLD' || event.status === 'CONFIRMED') && BigInt(money.pending) > 0n
  const canManage = role !== 'SELLER'
  const statusPaint = EVENT_STATUS_PAINT[event.status]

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
        {event.status === 'HOLD' && event.holdExpiresLabel ? (
          <p className="font-semibold text-warning">Apartado vence: {event.holdExpiresLabel}</p>
        ) : null}
        {event.occupancyLabel ? (
          <p className="text-sm">Ocupa el salón: {event.occupancyLabel}</p>
        ) : null}
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Contratado</dt>
            <dd className="font-semibold whitespace-nowrap tabular-nums">
              {formatMoney(contracted)}
            </dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Cobrado</dt>
            <dd className="font-semibold whitespace-nowrap tabular-nums">
              {formatMoney(BigInt(money.collected))}
            </dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Pendiente</dt>
            <dd className="font-semibold whitespace-nowrap tabular-nums">
              {formatMoney(BigInt(money.pending))}
            </dd>
          </div>
          <div>
            <dt className="text-[0.8125rem] text-muted-foreground">Saldo a favor</dt>
            <dd className="font-semibold whitespace-nowrap tabular-nums">
              {formatMoney(BigInt(money.credit))}
            </dd>
          </div>
        </dl>
        {money.anticipoInsuficiente && money.minDeposit !== null ? (
          <p className="font-semibold text-warning">
            Confirmado sin anticipo completo: faltan{' '}
            {formatMoney(BigInt(money.minDeposit) - BigInt(money.collected))} para el anticipo
            mínimo.
          </p>
        ) : null}
        {money.apartadoVencidoConAbono ? (
          <p className="font-semibold text-warning">
            Apartado vencido con abono: decide un administrador.
          </p>
        ) : null}
        {showSettle ? (
          <p className={money.liquidacionVencida ? 'font-semibold text-destructive' : 'text-sm'}>
            {money.liquidacionVencida
              ? 'Liquidación vencida: era antes del '
              : 'Liquidar antes del '}
            {formatLongDate(money.settleBy as LocalDate)}
          </p>
        ) : null}
        {overBase ? (
          <p className="font-semibold text-warning">
            Comisión sobre la base: el contratado bajó de lo ya comisionado. Se ajusta con un
            asiento manual (comisiones, V6).
          </p>
        ) : null}
      </header>
      <div
        role="tablist"
        aria-label="Secciones del evento"
        className="sticky top-0 z-10 -mx-4 flex flex-wrap bg-background px-4 md:-mx-8 md:px-8"
      >
        {visibleTabs.map((item) => {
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
          <>
            {dataFields.editable ? (
              <Data
                key={`${event.eventDate}\0${event.attendees ?? ''}\0${event.type ?? ''}\0${event.notes ?? ''}`}
                event={event}
                fields={dataFields}
              />
            ) : (
              <DataSummary event={event} />
            )}
            <SchedulingActions
              key={event.status}
              event={{
                id: event.id,
                status: event.status,
                eventDate: event.eventDate,
                venueId: event.venue.id,
                occupancyMode: event.venue.occupancyMode,
                startLocal: event.startLocal,
                endLocal: event.endLocal,
                endsNextDay: event.endsNextDay,
              }}
              canHold={canHold}
              canManage={canManage}
              canComplete={canComplete}
              venues={venues}
              canBackdate={canBackdate}
              today={today}
            />
          </>
        ) : null}
        {tab === 'precio' ? (
          <Price
            event={event}
            packages={packages}
            services={services}
            canFreePrice={canManage}
            editable={pricePolicy.editable}
            canRemove={pricePolicy.canRemove}
            catalogOnly={pricePolicy.catalogOnly}
            reasonRequired={pricePolicy.reasonRequired}
            lockedMessage={pricePolicy.message}
          />
        ) : null}
        {tab === 'pagos' ? (
          <PaymentsTab
            eventId={event.id}
            status={event.status}
            money={money}
            payments={payments}
            documents={documents}
            availability={availability}
            canBackdate={canBackdate}
            canReverse={canReverse}
            canRefund={canRefund}
            refundAllowed={refundAllowed}
            today={today}
          />
        ) : null}
        {tab === 'documentos' && documents.enabled ? (
          <DocumentsTab eventId={event.id} view={documentsTab} share={documents} />
        ) : null}
        {tab === 'historial' ? <History rows={history} /> : null}
      </div>
      {canManage && SELLER_CHANGEABLE.includes(event.status) ? (
        <ChangeSellerForm
          key={event.seller.id}
          eventId={event.id}
          sellers={sellers}
          currentSellerId={event.seller.id}
        />
      ) : null}
      {canManage && CANCELLABLE.includes(event.status) ? (
        <CancelForm eventId={event.id} maxCharge={money.contracted} />
      ) : null}
    </div>
  )
}
