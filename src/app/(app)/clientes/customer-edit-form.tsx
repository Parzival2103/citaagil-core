'use client'

import { useActionState, useState } from 'react'
import { updateCustomerAction } from './actions'

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'

export function CustomerEditForm({
  customer,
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
}) {
  const boundAction = updateCustomerAction.bind(null, customer.id)
  const [state, action, pending] = useActionState(boundAction, null)
  const [name, setName] = useState(customer.name)
  const [phone, setPhone] = useState(customer.phone)
  const [origin, setOrigin] = useState(customer.origin ?? '')
  const [notes, setNotes] = useState(customer.notes ?? '')
  const [pipelineStage, setPipelineStage] = useState(customer.pipelineStage)
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)
  const duplicate = state?.ok && state.data.kind === 'duplicate' ? state.data.matches : null
  const updated = state?.ok && state.data.kind === 'updated'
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
    confirmedPhone !== null && phone === confirmedPhone && phone === alertPhone

  return (
    <form action={action} className="grid max-w-md gap-3 border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">Editar cliente</h2>
      <input type="hidden" name="confirmDuplicate" value={confirmDuplicate ? '1' : ''} />
      <label className="grid gap-1">
        <span>Nombre</span>
        <input
          name="name"
          required
          autoComplete="name"
          className={fieldClass}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="grid gap-1">
        <span>Teléfono</span>
        <input
          name="phone"
          required
          inputMode="tel"
          autoComplete="tel"
          className={fieldClass}
          value={phone}
          onChange={(event) => {
            const next = event.target.value
            setPhone(next)
            if (confirmedPhone !== null && next !== confirmedPhone) setConfirmedPhone(null)
          }}
        />
      </label>
      <label className="grid gap-1">
        <span>Origen</span>
        <input
          name="origin"
          className={fieldClass}
          value={origin}
          onChange={(event) => setOrigin(event.target.value)}
        />
      </label>
      <label className="grid gap-1">
        <span>Notas</span>
        <textarea
          name="notes"
          className={`${fieldClass} min-h-20`}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </label>
      <label className="grid gap-1">
        <span>Etapa</span>
        <select
          name="pipelineStage"
          className={fieldClass}
          value={pipelineStage}
          onChange={(event) => setPipelineStage(event.target.value)}
        >
          <option value="CONTACTADO">Contactado</option>
          <option value="COTIZADO">Cotizado</option>
          <option value="SEGUIMIENTO">Seguimiento</option>
          <option value="GANADO">Ganado</option>
          <option value="PERDIDO">Perdido</option>
        </select>
      </label>
      {duplicate && duplicate.length > 0 ? (
        <div className="border border-warning bg-card p-3" role="alert">
          <p className="font-semibold">Ese teléfono ya pertenece a otro cliente:</p>
          <ul className="mt-1">
            {duplicate.map((m) => (
              <li key={m.id}>
                {m.name} · {m.phone}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="mt-2 inline-flex min-h-11 items-center border border-border bg-card px-3"
            onClick={() => {
              if (alertPhone && phone === alertPhone) setConfirmedPhone(alertPhone)
            }}
          >
            Guardar de todos modos
          </button>
        </div>
      ) : null}
      {updated ? <p role="status">Cliente actualizado.</p> : null}
      {state && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.error.message}
        </p>
      ) : null}
      <button type="submit" className={`${primaryButton} w-fit`} disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar cambios'}
      </button>
    </form>
  )
}
