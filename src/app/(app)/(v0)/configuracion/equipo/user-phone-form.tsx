'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/form-message'
import { updateUserPhoneAction } from './actions'

export function UserPhoneForm({
  userId,
  name,
  phone,
}: {
  userId: string
  name: string
  phone: string | null
}) {
  const [state, action, pending] = useActionState(updateUserPhoneAction, null)
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="userId" value={userId} />
      <label className="grid gap-1">
        <span className="text-sm">Teléfono de {name}</span>
        <input
          name="phone"
          inputMode="numeric"
          defaultValue={phone ?? ''}
          placeholder="10 dígitos"
          className="min-h-11 border border-border bg-card px-2.5 text-base"
        />
      </label>
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Guardando…' : 'Guardar teléfono'}
      </Button>
      <FormMessage state={state} />
      {phone ? null : (
        <p className="w-full text-sm">Sin teléfono: no recibirá avisos de citas por WhatsApp.</p>
      )}
    </form>
  )
}
