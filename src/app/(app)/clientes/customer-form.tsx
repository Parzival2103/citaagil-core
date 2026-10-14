'use client'

import { useActionState, useState } from 'react'
import { createCustomerAction } from './actions'

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'

export function CustomerForm() {
  const [state, action, pending] = useActionState(createCustomerAction, null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [origin, setOrigin] = useState('')
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)
  const [prevState, setPrevState] = useState(state)
  const duplicate = state?.ok && state.data.kind === 'duplicate' ? state.data.matches : null
  const created = state?.ok && state.data.kind === 'created'
  const alertPhone =
    duplicate && duplicate.length > 0 && duplicate.every((m) => m.phone === duplicate[0]?.phone)
      ? (duplicate[0]?.phone ?? null)
      : null
  const showingDuplicate = alertPhone !== null
  const [prevShowingDuplicate, setPrevShowingDuplicate] = useState(showingDuplicate)
  if (state !== prevState) {
    setPrevState(state)
    if (created) {
      setName('')
      setPhone('')
      setOrigin('')
    }
  }
  if (showingDuplicate !== prevShowingDuplicate) {
    setPrevShowingDuplicate(showingDuplicate)
    if (!showingDuplicate) setConfirmedPhone(null)
  }
  const confirmDuplicate =
    confirmedPhone !== null && phone === confirmedPhone && phone === alertPhone

  return (
    <form action={action} className="grid max-w-md gap-3 border border-border bg-card p-4">
      <h2 className="text-sm font-semibold">Nuevo cliente</h2>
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
      {duplicate && duplicate.length > 0 ? (
        <div className="border border-warning bg-card p-3" role="alert">
          <p className="font-semibold">Ya existe un cliente con este teléfono:</p>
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
            Crear uno nuevo de todos modos
          </button>
        </div>
      ) : null}
      {created ? <p role="status">Cliente creado.</p> : null}
      {state && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.error.message}
        </p>
      ) : null}
      <button type="submit" className={`${primaryButton} w-fit`} disabled={pending}>
        {pending ? 'Guardando…' : 'Crear cliente'}
      </button>
    </form>
  )
}
