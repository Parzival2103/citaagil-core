'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { submitWithoutReset } from '../../submit-without-reset'
import { createDraftAction } from '../../calendario/actions'

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'

/** Captura rápida con el cliente ya elegido: solo fecha de interés y salón (si hay más de uno). */
export function NewReservationForm({
  customerId,
  venues,
  showVenueField,
  defaultDate,
}: {
  customerId: string
  venues: { id: string; name: string }[]
  showVenueField: boolean
  defaultDate: string
}) {
  const [state, action, pending] = useActionState(createDraftAction, null)

  if (state?.ok && state.data.kind === 'created') {
    return (
      <div role="status" className="grid max-w-md gap-2 border border-border bg-card p-4">
        <p className="font-semibold">Guardado como borrador</p>
        <p>La fecha no está apartada.</p>
        <Link href={`/eventos/${state.data.eventId}`} className={primaryButton}>
          Completar
        </Link>
      </div>
    )
  }
  if (venues.length === 0) {
    return (
      <p className="text-muted-foreground">No tienes salones asignados para crear una reserva.</p>
    )
  }
  return (
    <form
      onSubmit={submitWithoutReset(action)}
      className="grid max-w-md gap-3 border border-border bg-card p-4"
    >
      <h2 className="text-sm font-semibold">Nueva reserva</h2>
      <input type="hidden" name="customerId" value={customerId} />
      <label className="grid gap-1">
        <span>Fecha de interés</span>
        <input
          name="interestDate"
          type="date"
          required
          defaultValue={defaultDate}
          className={fieldClass}
        />
      </label>
      {showVenueField ? (
        <label className="grid gap-1">
          <span>Salón</span>
          <select name="venueId" defaultValue={venues[0]?.id} className={fieldClass}>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Queda como borrador. La fecha no queda apartada.
      </p>
      {state && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.error.message}
        </p>
      ) : null}
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar borrador'}
      </button>
    </form>
  )
}
