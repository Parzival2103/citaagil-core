'use client'

import { useRef, useState, useTransition, type FormEvent } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { TimeRangeFields } from '@/components/scheduling/time-range-fields'
import { formatMoney } from '@/lib/money'
import type { Result } from '@/lib/result'
import {
  cancelEventAction,
  completeEventAction,
  confirmWithoutDepositAction,
  extendHoldAction,
  holdEventAction,
  rescheduleEventAction,
} from './actions'
import { PaymentFields } from './payment-fields'

export const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
export const primaryButton =
  'inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'
const dangerButton =
  'inline-flex min-h-11 w-fit items-center border border-destructive px-3.5 text-destructive disabled:opacity-100'

/**
 * Envía un formulario a una Server Action y muestra su error, sin `<form action>`: así React no
 * vacía los campos cuando el servidor responde con error (C-9). Con `idempotent`, añade la clave
 * de §5.5: se crea en el primer envío del formulario abierto, se conserva ante un error o un
 * fallo de red (el reintento no duplica el efecto, C-8) y se renueva solo tras un éxito. No se
 * genera al renderizar, para que el HTML del servidor y el del cliente coincidan.
 */
export function useSubmit<T>(
  run: (fd: FormData) => Promise<Result<T>>,
  opts: { idempotent?: boolean; onSuccess?: () => void } = {},
) {
  const keyRef = useRef<string | null>(null)
  const inFlight = useRef(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    const form = event.currentTarget
    const fd = new FormData(form)
    if (opts.idempotent) {
      keyRef.current ??= crypto.randomUUID()
      fd.set('idempotencyKey', keyRef.current)
    }
    setError(null)
    startTransition(async () => {
      try {
        const result = await run(fd)
        if (result.ok) {
          keyRef.current = null
          form.reset()
          opts.onSuccess?.()
        } else {
          setError(result.error.message)
        }
      } catch {
        setError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.')
      } finally {
        inFlight.current = false
      }
    })
  }
  return { onSubmit, pending, error }
}

export function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-destructive">
      {message}
    </p>
  ) : null
}

export function CancelForm({ eventId, maxCharge }: { eventId: string; maxCharge: string }) {
  const { onSubmit, pending, error } = useSubmit((fd) => cancelEventAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form onSubmit={onSubmit} className="mt-6 grid max-w-md gap-2 border-t border-border pt-4">
      <h2 className="text-sm font-semibold">Cancelar evento</h2>
      <label className="grid gap-1">
        <span>Motivo de cancelación</span>
        <input name="reason" required minLength={3} className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Cargo por cancelación (opcional)</span>
        <input
          name="cancellationCharge"
          inputMode="decimal"
          placeholder="0.00"
          aria-describedby="cargo-ayuda"
          className={fieldClass}
        />
      </label>
      <p id="cargo-ayuda" className="text-sm text-muted-foreground">
        Máximo {formatMoney(BigInt(maxCharge))}. Vacío = sin cargo.
      </p>
      <FormError message={error} />
      <button type="submit" className={dangerButton} disabled={pending}>
        {pending ? 'Cancelando…' : 'Cancelar evento'}
      </button>
    </form>
  )
}

export type VenueOption = {
  id: string
  name: string
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
}

type SchedulingEvent = {
  id: string
  status: EventStatus
  eventDate: string
  venueId: string
  occupancyMode: VenueOption['occupancyMode']
  startLocal: string | null
  endLocal: string | null
  endsNextDay: boolean
}

const UNSUPPORTED_VENUE = 'Este salón todavía no admite apartados desde la app.'

/** Casilla y campos de "Registrar abono ahora" (D-15). Sin marcar, el formulario no envía abono. */
function PaymentOption({
  checked,
  onChange,
  amount,
  onAmountChange,
  canBackdate,
  today,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  amount: string
  onAmountChange: (value: string) => void
  canBackdate: boolean
  today: string
}) {
  return (
    <>
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          name="withPayment"
          value="1"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="size-5"
        />
        <span>Registrar abono ahora</span>
      </label>
      {checked ? (
        <fieldset className="grid gap-3 border border-border p-3">
          <legend className="px-1 text-sm font-semibold">Abono</legend>
          <PaymentFields
            prefix="pay"
            amount={amount}
            onAmountChange={onAmountChange}
            canBackdate={canBackdate}
            today={today}
          />
        </fieldset>
      ) : null}
    </>
  )
}

function HoldForm({
  event,
  canManage,
  canBackdate,
  today,
}: {
  event: SchedulingEvent
  canManage: boolean
  canBackdate: boolean
  today: string
}) {
  const [withPayment, setWithPayment] = useState(false)
  const [amount, setAmount] = useState('')
  const { onSubmit, pending, error } = useSubmit((fd) => holdEventAction(event.id, fd), {
    idempotent: true,
    onSuccess: () => {
      setWithPayment(false)
      setAmount('')
    },
  })
  const reHold = event.status === 'EXPIRED'
  const label = reHold ? 'Re-apartar' : 'Apartar'
  // §4.3: re-apartar con abono es de P/A, con motivo.
  const paymentAllowed = !reHold || canManage
  if (event.occupancyMode === 'SHIFTS') {
    return <p className="text-muted-foreground">{UNSUPPORTED_VENUE}</p>
  }
  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <h3 className="font-semibold">{label} la fecha</h3>
      {event.occupancyMode === 'TIME_RANGE' ? (
        <TimeRangeFields defaults={event} />
      ) : (
        <p className="text-sm text-muted-foreground">Se aparta el día completo.</p>
      )}
      <p className="text-sm text-muted-foreground">
        El apartado vence si no se confirma antes del plazo.
      </p>
      {paymentAllowed ? (
        <PaymentOption
          checked={withPayment}
          onChange={setWithPayment}
          amount={amount}
          onAmountChange={setAmount}
          canBackdate={canBackdate}
          today={today}
        />
      ) : null}
      {reHold && withPayment ? (
        <label className="grid gap-1">
          <span>Motivo</span>
          <input name="reason" required minLength={3} className={fieldClass} />
        </label>
      ) : null}
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Apartando…' : withPayment ? `${label} y abonar` : label}
      </button>
    </form>
  )
}

function ExtendForm({
  eventId,
  canBackdate,
  today,
}: {
  eventId: string
  canBackdate: boolean
  today: string
}) {
  const [withPayment, setWithPayment] = useState(false)
  const [amount, setAmount] = useState('')
  const { onSubmit, pending, error } = useSubmit((fd) => extendHoldAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => {
      setWithPayment(false)
      setAmount('')
    },
  })
  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <h3 className="font-semibold">Extender apartado</h3>
      <label className="grid gap-1">
        <span>Motivo</span>
        <input name="reason" required minLength={3} className={fieldClass} />
      </label>
      <PaymentOption
        checked={withPayment}
        onChange={setWithPayment}
        amount={amount}
        onAmountChange={setAmount}
        canBackdate={canBackdate}
        today={today}
      />
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Extendiendo…' : withPayment ? 'Extender y abonar' : 'Extender apartado'}
      </button>
    </form>
  )
}

function ReasonForm({
  title,
  submitLabel,
  pendingLabel,
  run,
}: {
  title: string
  submitLabel: string
  pendingLabel: string
  run: (fd: FormData) => Promise<Result<unknown>>
}) {
  const { onSubmit, pending, error } = useSubmit(run)
  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <h3 className="font-semibold">{title}</h3>
      <label className="grid gap-1">
        <span>Motivo</span>
        <input name="reason" required minLength={3} className={fieldClass} />
      </label>
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  )
}

function RescheduleForm({ event, venues }: { event: SchedulingEvent; venues: VenueOption[] }) {
  const { onSubmit, pending, error } = useSubmit((fd) => rescheduleEventAction(event.id, fd), {
    idempotent: true,
  })
  const [venueId, setVenueId] = useState(
    venues.some((v) => v.id === event.venueId) ? event.venueId : (venues[0]?.id ?? ''),
  )
  const selected = venues.find((v) => v.id === venueId)
  if (!selected) return <p className="text-muted-foreground">{UNSUPPORTED_VENUE}</p>
  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <h3 className="font-semibold">Reprogramar</h3>
      {venues.length > 1 ? (
        <label className="grid gap-1">
          <span>Salón</span>
          <select
            name="venueId"
            value={selected.id}
            onChange={(e) => setVenueId(e.target.value)}
            className={fieldClass}
          >
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="venueId" value={selected.id} />
      )}
      <label className="grid gap-1">
        <span>Nueva fecha</span>
        <input
          name="eventDate"
          type="date"
          required
          defaultValue={event.eventDate}
          className={fieldClass}
        />
      </label>
      {selected.occupancyMode === 'TIME_RANGE' ? (
        <TimeRangeFields
          key={selected.id}
          defaults={selected.id === event.venueId ? event : undefined}
        />
      ) : null}
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Reprogramando…' : 'Reprogramar'}
      </button>
    </form>
  )
}

function CompleteForm({ eventId }: { eventId: string }) {
  const { onSubmit, pending, error } = useSubmit(() => completeEventAction(eventId))
  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <h3 className="font-semibold">Evento realizado</h3>
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Guardando…' : 'Marcar realizado'}
      </button>
    </form>
  )
}

/** Acciones de reserva según estado y rol (alcance V2 "Pantallas" → Detalle). */
export function SchedulingActions({
  event,
  canHold,
  canManage,
  canComplete,
  venues,
  canBackdate,
  today,
}: {
  event: SchedulingEvent
  canHold: boolean
  canManage: boolean
  canComplete: boolean
  venues: VenueOption[]
  canBackdate: boolean
  today: string
}) {
  const s = event.status
  const showHold = canHold && (s === 'DRAFT' || s === 'QUOTED' || s === 'EXPIRED')
  const showHoldManagement = canManage && s === 'HOLD'
  const showReschedule = canManage && (s === 'HOLD' || s === 'CONFIRMED')
  const showComplete = canManage && s === 'CONFIRMED'
  const reschedulable = venues.filter((v) => v.occupancyMode !== 'SHIFTS')
  const nothing = !showHold && !showHoldManagement && !showReschedule && !showComplete

  return (
    <section
      aria-labelledby="reserva-acciones"
      className="mt-6 grid max-w-md gap-5 border-t border-border pt-4"
    >
      <h2 id="reserva-acciones" className="text-sm font-semibold">
        Reserva
      </h2>
      {showHold ? (
        <HoldForm event={event} canManage={canManage} canBackdate={canBackdate} today={today} />
      ) : null}
      {showHoldManagement ? (
        <>
          <ReasonForm
            title="Confirmar sin anticipo"
            submitLabel="Confirmar sin anticipo"
            pendingLabel="Confirmando…"
            run={(fd) => confirmWithoutDepositAction(event.id, fd)}
          />
          <ExtendForm eventId={event.id} canBackdate={canBackdate} today={today} />
        </>
      ) : null}
      {showReschedule ? <RescheduleForm event={event} venues={reschedulable} /> : null}
      {showComplete ? (
        canComplete ? (
          <CompleteForm eventId={event.id} />
        ) : (
          <p className="text-muted-foreground">
            Podrás marcarlo como realizado cuando termine la ocupación del salón.
          </p>
        )
      ) : null}
      {nothing ? (
        <p className="text-muted-foreground">Sin acciones de reserva en este estado.</p>
      ) : null}
    </section>
  )
}
