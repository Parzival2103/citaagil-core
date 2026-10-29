'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import type { DuplicateMatch } from '@/modules/customers/queries'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { useToast, withToast } from '@/components/toast'
import { FormAlert } from '@/components/ui/form-alert'
import { DuplicateMatches } from '../duplicate-matches'
import { usePhoneMatches } from '../use-phone-matches'
import { createCustomerAction } from './actions'

export function CustomerForm() {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(createCustomerAction, toast, (r) =>
      r.ok && r.data.kind === 'created' ? 'Cliente creado.' : null,
    ),
    null,
  )
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [origin, setOrigin] = useState('')
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)
  const live = usePhoneMatches(phone)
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

  const renderViewCustomer = (m: DuplicateMatch) => (
    <Link
      href={`/clientes/${m.id}`}
      className="inline-flex min-h-11 items-center font-semibold text-primary-on-page underline"
    >
      Ver cliente existente
    </Link>
  )

  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="confirmDuplicate" value={confirmDuplicate ? '1' : ''} />
      <Field label="Nombre" htmlFor="cliente-1">
        <input
          name="name"
          required
          autoComplete="name"
          className={controlClass}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field label="Teléfono" htmlFor="cliente-2">
        <input
          name="phone"
          required
          inputMode="tel"
          autoComplete="tel"
          className={controlClass}
          value={phone}
          onChange={(event) => {
            const next = event.target.value
            setPhone(next)
            if (confirmedPhone !== null && next !== confirmedPhone) setConfirmedPhone(null)
          }}
        />
      </Field>
      <Field label="Origen" htmlFor="cliente-3">
        <input
          name="origin"
          className={controlClass}
          value={origin}
          onChange={(event) => setOrigin(event.target.value)}
        />
      </Field>
      {duplicate && duplicate.length > 0 ? (
        <DuplicateMatches matches={duplicate} live={false} renderAction={renderViewCustomer}>
          <Button
            type="button"
            variant="outline"
            className="mt-2"
            onClick={() => {
              if (alertPhone && phone === alertPhone) setConfirmedPhone(alertPhone)
            }}
          >
            Crear uno nuevo de todos modos
          </Button>
        </DuplicateMatches>
      ) : live.matches.length > 0 ? (
        <DuplicateMatches matches={live.matches} live renderAction={renderViewCustomer} />
      ) : null}
      <FormAlert tone="error" message={state && !state.ok ? state.error.message : null} />
      <Button type="submit" loading={pending} className="w-fit">
        {pending ? 'Guardando…' : 'Crear cliente'}
      </Button>
    </form>
  )
}
