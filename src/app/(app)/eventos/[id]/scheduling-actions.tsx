'use client'

import { useState } from 'react'
import { Ban, CalendarCheck, CalendarClock, CircleCheck } from 'lucide-react'
import { cn } from 'cn'
import { ActionHeader, TabSection, actionCardClass, detailCardClass } from './detail-section'
import type { EventStatus } from '@/generated/prisma/enums'
import { TimeRangeFields } from '@/components/scheduling/time-range-fields'
import { useToast } from '@/components/toast'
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
  const toast = useToast()
  const { onSubmit, pending, error } = useSubmit((fd) => cancelEventAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => toast('Evento cancelado'),
  })
  return (
    <form onSubmit={onSubmit} className={actionCardClass}>
      <ActionHeader
        icon={Ban}
        tone="danger"
        title="Cancelar evento"
        description="La fecha queda libre. Los abonos ya recibidos no se tocan."
      />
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
      <Button variant="destructive" loading={pending} type="submit" className="w-fit">
        {pending ? null : <Ban aria-hidden />}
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
  allowGuarantee?: boolean | undefined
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
  allowGuarantee,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  amount: string
  onAmountChange: (value: string) => void
  canBackdate: boolean
  today: string
  requireProof: boolean
  allowGuarantee?: boolean | undefined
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
            allowGuarantee={allowGuarantee}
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
  allowGuarantee,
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
          allowGuarantee={allowGuarantee}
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
  allowGuarantee,
}: {
  eventId: string
  canBackdate: boolean
  today: string
  requireProof: boolean
  allowGuarantee?: boolean | undefined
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
        allowGuarantee={allowGuarantee}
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

export function RescheduleForm({
  event,
  venues,
  today,
}: {
  event: SchedulingEvent
  venues: VenueOption[]
  today: string
}) {
  const toast = useToast()
  const { onSubmit, pending, error } = useSubmit((fd) => rescheduleEventAction(event.id, fd), {
    idempotent: true,
    onSuccess: () => toast('Evento reprogramado'),
  })
  const [venueId, setVenueId] = useState(
    venues.some((v) => v.id === event.venueId) ? event.venueId : (venues[0]?.id ?? ''),
  )
  const selected = venues.find((v) => v.id === venueId)
  if (!selected) return <p className="text-muted-foreground">{UNSUPPORTED_VENUE}</p>
  return (
    <form onSubmit={onSubmit} className={actionCardClass}>
      <ActionHeader
        icon={CalendarClock}
        title="Reprogramar"
        description="Cambia la fecha o el horario de la reserva."
      />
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
      <Button loading={pending} type="submit" className="w-fit">
        {pending ? null : <CalendarClock aria-hidden />}
        {pending ? 'Reprogramando…' : 'Reprogramar'}
      </Button>
    </form>
  )
}

export function CompleteForm({ eventId }: { eventId: string }) {
  const toast = useToast()
  const { onSubmit, pending, error } = useSubmit(() => completeEventAction(eventId), {
    onSuccess: () => toast('Evento marcado como realizado'),
  })
  return (
    <form onSubmit={onSubmit} className={actionCardClass}>
      <ActionHeader
        icon={CircleCheck}
        title="Evento realizado"
        description="Se marca cuando termina la ocupación del salón."
      />
      <FormError message={error} />
      <Button loading={pending} type="submit" className="w-fit">
        {pending ? null : <CircleCheck aria-hidden />}
        {pending ? 'Guardando…' : 'Marcar realizado'}
      </Button>
    </form>
  )
}

/** Acciones de reserva que quedan en Pagos: apartar, confirmar sin anticipo y extender. */
export function SchedulingActions({
  event,
  canHold,
  canManage,
  canBackdate,
  today,
  requireProof,
  allowGuarantee,
  holdInEntry = false,
}: {
  event: SchedulingEvent
  canHold: boolean
  canManage: boolean
  canBackdate: boolean
  today: string
  requireProof: boolean
  allowGuarantee?: boolean | undefined
  /** El apartado vive en el botón de Pagos: aquí solo quedan las acciones de gestión. */
  holdInEntry?: boolean
}) {
  const s = event.status
  const showHold = canHold && (s === 'DRAFT' || s === 'QUOTED' || s === 'EXPIRED')
  const showHoldManagement = canManage && s === 'HOLD'
  const showForm = showHold && !holdInEntry

  if (!showForm && !showHoldManagement) return null

  return (
    <TabSection id="reserva-acciones" icon={CalendarCheck} title="Reserva">
      <div className={cn(detailCardClass, 'grid gap-5 p-inset sm:p-card')}>
        {showForm ? (
          <HoldForm
            event={event}
            canManage={canManage}
            canBackdate={canBackdate}
            today={today}
            requireProof={requireProof}
            allowGuarantee={allowGuarantee}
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
              allowGuarantee={allowGuarantee}
            />
          </>
        ) : null}
      </div>
    </TabSection>
  )
}
