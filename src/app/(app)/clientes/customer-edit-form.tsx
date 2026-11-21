'use client'

import { useActionState, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { PhoneField } from '@/components/phone-field'
import { samePhone } from '@/lib/phone-mx'
import { useToast, withToast } from '@/components/toast'
import { FormAlert } from '@/components/ui/form-alert'
import { updateCustomerAction } from './actions'

export function CustomerEditForm({
  customer,
  onSaved,
}: {
  customer: {
    id: string
    name: string
    phone: string
    email: string | null
    origin: string | null
    notes: string | null
    pipelineStage: string
  }
  /** Se llama cuando el servidor confirmó el guardado (`kind: 'updated'`), nunca con un aviso de duplicado. */
  onSaved?: () => void
}) {
  const boundAction = updateCustomerAction.bind(null, customer.id)
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(boundAction, toast, (r) =>
      r.ok && r.data.kind === 'updated' ? 'Cliente actualizado.' : null,
    ),
    null,
  )
  const saved = state?.ok === true && state.data.kind === 'updated'
  useEffect(() => {
    if (saved) onSaved?.()
  }, [saved, onSaved])
  const [name, setName] = useState(customer.name)
  const [phone, setPhone] = useState(customer.phone)
  const [origin, setOrigin] = useState(customer.origin ?? '')
  const [notes, setNotes] = useState(customer.notes ?? '')
  const [pipelineStage, setPipelineStage] = useState(customer.pipelineStage)
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)
  const duplicate = state?.ok && state.data.kind === 'duplicate' ? state.data.matches : null
  const alertPhone =
    duplicate && duplicate.length > 0 && duplicate.every((m) => m.phone === duplicate[0]?.phone)
      ? (duplicate[0]?.phone ?? null)
      : null
  const showingDuplicate = alertPhone !== null
  const [prevShowingDuplicate, setPrevShowingDuplicate] = useState(showingDuplicate)
  if (showingDuplicate !== prevShowingDuplicate) {
    setPrevShowingDuplicate(showingDuplicate)
    if (!showingDuplicate) setConfirmedPhone(null)
  }
  const confirmDuplicate =
    confirmedPhone !== null && samePhone(phone, confirmedPhone) && samePhone(phone, alertPhone)

  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="confirmDuplicate" value={confirmDuplicate ? '1' : ''} />
      <Field label="Nombre" htmlFor="editar-1">
        <input
          name="name"
          required
          autoComplete="name"
          className={controlClass}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field label="Teléfono" htmlFor="editar-2">
        <PhoneField
          name="phone"
          required
          value={phone}
          onValueChange={(next) => {
            setPhone(next)
            if (confirmedPhone !== null && !samePhone(next, confirmedPhone)) setConfirmedPhone(null)
          }}
        />
      </Field>
      <Field label="Origen" htmlFor="editar-3">
        <input
          name="origin"
          className={controlClass}
          value={origin}
          onChange={(event) => setOrigin(event.target.value)}
        />
      </Field>
      <Field label="Notas" htmlFor="editar-4">
        <textarea
          name="notes"
          className={`${controlClass} min-h-20`}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </Field>
      <Field label="Etapa" htmlFor="editar-5">
        <select
          name="pipelineStage"
          className={controlClass}
          value={pipelineStage}
          onChange={(event) => setPipelineStage(event.target.value)}
        >
          <option value="CONTACTADO">Contactado</option>
          <option value="COTIZADO">Cotizado</option>
          <option value="GANADO">Ganado</option>
          <option value="PERDIDO">Perdido</option>
        </select>
      </Field>
      {duplicate && duplicate.length > 0 ? (
        <div className="rounded-md border border-warning bg-card p-3" role="alert">
          <p className="font-semibold">Ese teléfono ya pertenece a otro cliente:</p>
          <ul className="mt-1">
            {duplicate.map((m) => (
              <li key={m.id}>
                {m.name} · {m.phone}
              </li>
            ))}
          </ul>
          <Button
            type="button"
            variant="outline"
            className="mt-2"
            onClick={() => {
              if (alertPhone && samePhone(phone, alertPhone)) setConfirmedPhone(alertPhone)
            }}
          >
            Guardar de todos modos
          </Button>
        </div>
      ) : null}
      <div className="grid gap-3">
        <FormAlert tone="error" message={state && !state.ok ? state.error.message : null} />
        <Button type="submit" loading={pending} className="w-fit">
          {pending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
      </div>
    </form>
  )
}
