'use client'

import { startTransition, useActionState, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import type { Result } from '@/lib/result'
import type { QuickCaptureResult } from '@/usecases/quick-capture'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { ContinueDialog } from '@/components/ui/floating-dialog'
import { FormError } from '@/components/ui/form-alert'
import { submitFailedResult } from '../../submit-failure'
import { createDraftAction } from '../../calendario/actions'

/** Qué botón guardó: «Guardar y continuar» abre el evento; «Guardar borrador» abre la ventana. */
type SaveIntent = 'draft' | 'continue'
type FormState = { result: Result<QuickCaptureResult> | null; intent: SaveIntent }

type Props = {
  customerId: string
  venues: { id: string; name: string }[]
  showVenueField: boolean
  defaultDate: string
  /** Hoy en la zona de la empresa: el servidor no registra días anteriores (Hallazgo 22). */
  today: string
}

/**
 * Captura rápida con el cliente ya elegido: solo fecha de interés y salón (si hay más de uno).
 * Cerrar la ventana de «Guardado como borrador» deja el formulario vacío: se remonta con otra
 * `key`, así no queda la misma fecha lista para chocar con el borrador recién guardado (EVT-RN-03).
 */
export function NewReservationForm(props: Props) {
  const [round, setRound] = useState(0)
  return <ReservationForm key={round} {...props} onDismiss={() => setRound((n) => n + 1)} />
}

function ReservationForm({
  customerId,
  venues,
  showVenueField,
  defaultDate,
  today,
  onDismiss,
}: Props & { onDismiss: () => void }) {
  const router = useRouter()
  const [state, action, pending] = useActionState(
    async (prev: FormState, formData: FormData): Promise<FormState> => {
      // Sin `intent` (Enter) vale «Guardar borrador» (P6).
      const intent: SaveIntent = formData.get('intent') === 'continue' ? 'continue' : 'draft'
      let result: Result<QuickCaptureResult>
      try {
        result = await createDraftAction(prev.result, formData)
      } catch (e) {
        result = await submitFailedResult(e)
      }
      // «Guardar y continuar»: abre el evento solo con la respuesta del servidor ya en la mano.
      if (intent === 'continue' && result.ok && result.data.kind === 'created')
        router.push(`/eventos/${result.data.eventId}`)
      return { result, intent }
    },
    { result: null, intent: 'draft' },
  )
  const result = state.result
  const createdId = result?.ok && result.data.kind === 'created' ? result.data.eventId : null
  const saved = createdId !== null
  // Con «Guardar y continuar» el envío termina al navegar: no queda bloqueado si se vuelve atrás.
  const busy = pending || (saved && state.intent === 'draft')

  if (venues.length === 0) {
    return (
      <p className="text-muted-foreground">No tienes salones asignados para crear una reserva.</p>
    )
  }

  // Envía el mismo FormData sin que React vacíe los campos al terminar (C-9), incluyendo el botón
  // que se pulsó (`intent`).
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const fd = new FormData(event.currentTarget, submitter)
    startTransition(() => action(fd))
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      {/* Primer submit del formulario: Enter guarda como «Guardar borrador». */}
      <button type="submit" name="intent" value="draft" hidden disabled={busy}>
        {pending ? 'Guardando…' : 'Guardar borrador'}
      </button>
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
      <FormError message={result && !result.ok ? result.error.message : null} />
      <div className="grid gap-2" aria-live="polite">
        <Button
          type="submit"
          name="intent"
          value="continue"
          loading={pending}
          disabled={busy}
          className="w-full"
        >
          {pending ? 'Guardando…' : 'Guardar y continuar'}
        </Button>
        <Button
          type="submit"
          name="intent"
          value="draft"
          variant="outline"
          disabled={busy}
          className="w-full"
        >
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </Button>
      </div>
      {createdId !== null ? (
        <ContinueDialog
          open={state.intent === 'draft'}
          // La cruz, Esc y el fondo cierran la ventana y dejan el formulario vacío (P2, P4).
          onClose={onDismiss}
          title="Guardado como borrador"
          description="La fecha no está apartada."
          continueLabel="Completar"
          continueHref={`/eventos/${createdId}`}
        />
      ) : null}
    </form>
  )
}
