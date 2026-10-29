'use client'

import { useActionState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { useToast, withToast } from '@/components/toast'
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
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(updateUserPhoneAction, toast, 'Guardado'),
    null,
  )
  return (
    <form onSubmit={submitWithoutReset(action)} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="userId" value={userId} />
      <label className="grid gap-1.5">
        <span className="text-sm font-medium">Teléfono de {name}</span>
        <input
          name="phone"
          inputMode="numeric"
          defaultValue={phone ?? ''}
          placeholder="10 dígitos"
          className={controlClass}
        />
      </label>
      <Button type="submit" variant="outline" loading={pending}>
        {pending ? 'Guardando…' : 'Guardar teléfono'}
      </Button>
      <FormError message={state && !state.ok ? state.error.message : null} />
      {phone ? null : (
        <p className="w-full text-sm">Sin teléfono: no recibirá avisos de citas por WhatsApp.</p>
      )}
    </form>
  )
}
