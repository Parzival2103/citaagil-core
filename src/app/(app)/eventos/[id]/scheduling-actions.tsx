'use client'

import { useState } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { TimeRangeFields } from '@/components/scheduling/time-range-fields'
import { FormError } from '@/components/ui/form-alert'
import { formatMoney } from '@/lib/money'
import type { Result } from '@/lib/result'
import { useSubmit } from '../../use-submit'
import {
  cancelEventAction,
  completeEventAction,
  confirmWithoutDepositAction,
  extendHoldAction,
  holdEventAction,
  rescheduleEventAction,
} from './actions'
import { PaymentFields } from './payment-fields'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'

export function CancelForm({ eventId, maxCharge }: { eventId: string; maxCharge: string }) {
  const { onSubmit, pending, error } = useSubmit((fd) => cancelEventAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form onSubmit={onSubmit} className="grid gap-3 border-t border-border pt-4">
      <h3 className="font-semibold">Cancelar evento</h3>
      <Field label="Motivo de cancelación" htmlFor="sched-1">
        <input name="reason" required minLength={3} className={controlClass} />
      </Field>
      <Field label="Cargo por cancelación (opcional)" htmlFor="sched-2">
        <input
          name="cancellationCharge"
          inputMode="decimal"
          placeholder="0.00"
          aria-describedby="cargo-ayuda"
          className={controlClass}
        />
      </Field>
      <p id="cargo-ayuda" className="text-sm text-muted-foreground">
        Máximo {formatMoney(BigInt(maxCharge))}. Vacío = sin cargo.
      </p>
      <FormError message={error} />
      <Button variant="destructive" loading={pending} type="submit">
        {pending ? 'Cancelando…' : 'Cancelar evento'}
      </Button>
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

export type HoldEntryProps = {
  event: SchedulingEvent
  canManage: boolean
  canBackdate: boolean
  today: string
  requireProof: boolean
}

/** Casilla y campos de "Registrar abono ahora" (D-15). Sin marcar, el formulario no envía abono. */
function PaymentOption({
  checked,
  onChange,
  amount,
  onAmountChange,
  canBackdate,
  today,
  requireProof,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  amount: string
  onAmountChange: (value: string) => void
  canBackdate: boolean
  today: string
  requireProof: boolean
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
            requireProof={requireProof}
          />
        </fieldset>
      ) : null}
    </>
  )
}

export function HoldForm({
  event,
  canManage,
  canBackdate,
  today,
  requireProof,
  defaultWithPayment = false,
  onDone,
}: HoldEntryProps & { defaultWithPayment?: boolean; onDone?: () => void }) {
  const [withPayment, setWithPayment] = useState(defaultWithPayment)
  const [amount, setAmount] = useState('')
  const { onSubmit, pending, error } = useSubmit((fd) => holdEventAction(event.id, fd), {
    idempotent: true,
    onSuccess: () => {
      setWithPayment(defaultWithPayment)
      setAmount('')
      onDone?.()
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
          requireProof={requireProof}
        />
      ) : null}
      {reHold && withPayment ? (
        <Field label="Motivo" htmlFor="sched-3">
          <input name="reason" required minLength={3} className={controlClass} />
        </Field>
      ) : null}
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? 'Apartando…' : withPayment ? `${label} y abonar` : label}
      </Button>
    </form>
  )
}

function ExtendForm({
  eventId,
  canBackdate,
  today,
  requireProof,
}: {
  eventId: string
  canBackdate: boolean
  today: string
  requireProof: boolean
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
      <Field label="Motivo" htmlFor="sched-4">
        <input name="reason" required minLength={3} className={controlClass} />
      </Field>
      <PaymentOption
        checked={withPayment}
        onChange={setWithPayment}
        amount={amount}
        onAmountChange={setAmount}
        canBackdate={canBackdate}
        today={today}
        requireProof={requireProof}
      />
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? 'Extendiendo…' : withPayment ? 'Extender y abonar' : 'Extender apartado'}
      </Button>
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
      <Field label="Motivo" htmlFor="sched-5">
        <input name="reason" required minLength={3} className={controlClass} />
      </Field>
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  )
}

function RescheduleForm({
  event,
  venues,
  today,
}: {
  event: SchedulingEvent
  venues: VenueOption[]
  today: string
}) {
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
        <Field label="Salón" htmlFor="sched-6">
          <select
            name="venueId"
            value={selected.id}
            onChange={(e) => setVenueId(e.target.value)}
            className={controlClass}
          >
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <input type="hidden" name="venueId" value={selected.id} />
      )}
      <Field label="Nueva fecha" htmlFor="sched-7">
        <input
          name="eventDate"
          type="date"
          required
          min={today}
          defaultValue={event.eventDate}
          className={controlClass}
        />
      </Field>
      {selected.occupancyMode === 'TIME_RANGE' ? (
        <TimeRangeFields
          key={selected.id}
          defaults={selected.id === event.venueId ? event : undefined}
        />
      ) : null}
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? 'Reprogramando…' : 'Reprogramar'}
      </Button>
    </form>
  )
}

function CompleteForm({ eventId }: { eventId: string }) {
  const { onSubmit, pending, error } = useSubmit(() => completeEventAction(eventId))
  return (
    <form onSubmit={onSubmit} className="grid gap-2">
      <h3 className="font-semibold">Evento realizado</h3>
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? 'Guardando…' : 'Marcar realizado'}
      </Button>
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
  requireProof,
  holdInEntry = false,
}: {
  event: SchedulingEvent
  canHold: boolean
  canManage: boolean
  canComplete: boolean
  venues: VenueOption[]
  canBackdate: boolean
  today: string
  requireProof: boolean
  /** El apartado vive en el botón de Pagos: aquí solo quedan las acciones de gestión. */
  holdInEntry?: boolean
}) {
  const s = event.status
  const showHold = canHold && (s === 'DRAFT' || s === 'QUOTED' || s === 'EXPIRED')
  const showHoldManagement = canManage && s === 'HOLD'
  const showReschedule = canManage && (s === 'HOLD' || s === 'CONFIRMED')
  const showComplete = canManage && s === 'CONFIRMED'
  const reschedulable = venues.filter((v) => v.occupancyMode !== 'SHIFTS')
  const nothing =
    !(showHold && !holdInEntry) && !showHoldManagement && !showReschedule && !showComplete

  return (
    <section
      aria-labelledby="reserva-acciones"
      className="mt-6 grid max-w-md gap-5 border-t border-border pt-4"
    >
      <h2 id="reserva-acciones" className="text-sm font-semibold">
        Reserva
      </h2>
      {showHold && !holdInEntry ? (
        <HoldForm
          event={event}
          canManage={canManage}
          canBackdate={canBackdate}
          today={today}
          requireProof={requireProof}
        />
      ) : null}
      {showHoldManagement ? (
        <>
          <ReasonForm
            title="Confirmar sin anticipo"
            submitLabel="Confirmar sin anticipo"
            pendingLabel="Confirmando…"
            run={(fd) => confirmWithoutDepositAction(event.id, fd)}
          />
          <ExtendForm
            eventId={event.id}
            canBackdate={canBackdate}
            today={today}
            requireProof={requireProof}
          />
        </>
      ) : null}
      {showReschedule ? (
        <RescheduleForm event={event} venues={reschedulable} today={today} />
      ) : null}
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
