'use client'

import { useRef, useState } from 'react'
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

export const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
export const primaryButton =
  'inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'
const dangerButton =
  'inline-flex min-h-11 w-fit items-center border border-destructive px-3.5 text-destructive disabled:opacity-100'

/**
 * Envía un formulario a una Server Action y muestra su error. Con `idempotent`, añade la clave de
 * §5.5: se crea en el primer envío del formulario abierto, se reutiliza si hay que reintentar (un
 * fallo de red no duplica el efecto) y se renueva solo tras un éxito. No se genera al renderizar
 * para que el HTML del servidor y el del cliente coincidan.
 */
function useSubmit<T>(
  run: (fd: FormData) => Promise<Result<T>>,
  opts: { idempotent?: boolean } = {},
) {
  const keyRef = useRef<string | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function action(fd: FormData) {
    setPending(true)
    setError(null)
    if (opts.idempotent) {
      keyRef.current ??= crypto.randomUUID()
      fd.set('idempotencyKey', keyRef.current)
    }
    const result = await run(fd)
    setPending(false)
    if (result.ok) keyRef.current = null
    else setError(result.error.message)
  }
  return { action, pending, error }
}

function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-destructive">
      {message}
    </p>
  ) : null
}

export function CancelForm({ eventId, maxCharge }: { eventId: string; maxCharge: string }) {
  const { action, pending, error } = useSubmit((fd) => cancelEventAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form action={action} className="mt-6 grid max-w-md gap-2 border-t border-border pt-4">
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

function HoldForm({ event }: { event: SchedulingEvent }) {
  const { action, pending, error } = useSubmit((fd) => holdEventAction(event.id, fd), {
    idempotent: true,
  })
  const label = event.status === 'EXPIRED' ? 'Re-apartar' : 'Apartar'
  if (event.occupancyMode === 'SHIFTS') {
    return <p className="text-muted-foreground">{UNSUPPORTED_VENUE}</p>
  }
  return (
    <form action={action} className="grid gap-2">
      <h3 className="font-semibold">{label} la fecha</h3>
      {event.occupancyMode === 'TIME_RANGE' ? (
        <TimeRangeFields defaults={event} />
      ) : (
        <p className="text-sm text-muted-foreground">Se aparta el día completo.</p>
      )}
      <p className="text-sm text-muted-foreground">
        El apartado vence si no se confirma antes del plazo.
      </p>
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Apartando…' : label}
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
  const { action, pending, error } = useSubmit(run)
  return (
    <form action={action} className="grid gap-2">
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
  const { action, pending, error } = useSubmit((fd) => rescheduleEventAction(event.id, fd), {
    idempotent: true,
  })
  const [venueId, setVenueId] = useState(
    venues.some((v) => v.id === event.venueId) ? event.venueId : (venues[0]?.id ?? ''),
  )
  const selected = venues.find((v) => v.id === venueId)
  if (!selected) return <p className="text-muted-foreground">{UNSUPPORTED_VENUE}</p>
  return (
    <form action={action} className="grid gap-2">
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
  const { action, pending, error } = useSubmit(() => completeEventAction(eventId))
  return (
    <form action={action} className="grid gap-2">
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
}: {
  event: SchedulingEvent
  canHold: boolean
  canManage: boolean
  canComplete: boolean
  venues: VenueOption[]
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
      {showHold ? <HoldForm event={event} /> : null}
      {showHoldManagement ? (
        <>
          <ReasonForm
            title="Confirmar sin anticipo"
            submitLabel="Confirmar sin anticipo"
            pendingLabel="Confirmando…"
            run={(fd) => confirmWithoutDepositAction(event.id, fd)}
          />
          <ReasonForm
            title="Extender apartado"
            submitLabel="Extender apartado"
            pendingLabel="Extendiendo…"
            run={(fd) => extendHoldAction(event.id, fd)}
          />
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
