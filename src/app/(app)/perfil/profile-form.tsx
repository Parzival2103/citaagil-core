'use client'

import { useActionState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormMessage } from '@/components/form-message'
import { updateProfileAction } from './actions'

type Profile = {
  name: string
  email: string
  phone: string | null
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(updateProfileAction, null)
  return (
    <form onSubmit={submitWithoutReset(action)} className="grid max-w-xl gap-4">
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">Correo</span>
        <p className="text-sm">{profile.email}</p>
      </div>
      <Field label="Nombre" htmlFor="name">
        <input
          id="name"
          name="name"
          type="text"
          autoComplete="name"
          defaultValue={profile.name}
          className={controlClass}
        />
      </Field>
      <Field label="Teléfono" htmlFor="phone" hint="10 dígitos. Vacío para quitarlo.">
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          defaultValue={profile.phone ?? ''}
          className={controlClass}
        />
      </Field>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <FormMessage state={state} success="Perfil guardado" />
        <Button type="submit" loading={pending}>
          {pending ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  )
}
