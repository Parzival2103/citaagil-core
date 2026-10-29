'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field, controlClass } from '@/components/ui/field'
import { useToast, withToast } from '@/components/toast'
import { FormError } from '@/components/ui/form-alert'
import { submitWithoutReset } from '../../submit-without-reset'
import { createDraftAction } from '../../calendario/actions'

/** Captura rápida con el cliente ya elegido: solo fecha de interés y salón (si hay más de uno). */
export function NewReservationForm({
  customerId,
  venues,
  showVenueField,
  defaultDate,
  today,
}: {
  customerId: string
  venues: { id: string; name: string }[]
  showVenueField: boolean
  defaultDate: string
  /** Hoy en la zona de la empresa: el servidor no registra días anteriores (Hallazgo 22). */
  today: string
}) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(createDraftAction, toast, (r) =>
      r.ok && r.data.kind === 'created' ? 'Guardado como borrador' : null,
    ),
    null,
  )

  // «Guardado como borrador» sale en el aviso flotante; aquí queda el paso siguiente.
  if (state?.ok && state.data.kind === 'created') {
    return (
      <Card className="px-4">
        <p>La fecha no está apartada.</p>
        <Link href={`/eventos/${state.data.eventId}`} className={`${buttonVariants()} w-fit`}>
          Completar
        </Link>
      </Card>
    )
  }
  if (venues.length === 0) {
    return (
      <p className="text-muted-foreground">No tienes salones asignados para crear una reserva.</p>
    )
  }
  return (
    <form onSubmit={submitWithoutReset(action)} className="grid gap-3">
      <input type="hidden" name="customerId" value={customerId} />
      <Field label="Fecha de interés" htmlFor="reserva-1">
        <input
          name="interestDate"
          type="date"
          required
          min={today}
          defaultValue={defaultDate}
          className={controlClass}
        />
      </Field>
      {showVenueField ? (
        <Field label="Salón" htmlFor="reserva-2">
          <select name="venueId" defaultValue={venues[0]?.id} className={controlClass}>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      <p className="text-sm text-muted-foreground">
        Queda como borrador. La fecha no queda apartada.
      </p>
      <FormError message={state && !state.ok ? state.error.message : null} />
      <Button type="submit" loading={pending} className="w-full">
        {pending ? 'Guardando…' : 'Guardar borrador'}
      </Button>
    </form>
  )
}
