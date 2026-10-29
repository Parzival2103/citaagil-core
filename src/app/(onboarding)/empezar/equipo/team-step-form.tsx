'use client'

import { useActionState } from 'react'
import { useToast, withToast } from '@/components/toast'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { addTeamMemberAction } from './actions'

export function TeamStepForm({
  venues,
  disabled,
}: {
  venues: { id: string; name: string }[]
  disabled: boolean
}) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(addTeamMemberAction, toast, 'Usuario agregado'),
    null,
  )
  const error = state && !state.ok ? state.error : null
  const fieldError = (field: string) => (error?.field === field ? error.message : null)

  if (disabled) {
    return (
      <p className="rounded-card bg-muted/40 p-3 text-sm">
        Llegaste al tope de usuarios de tu plan. Archiva uno en Configuración para agregar otro.
      </p>
    )
  }

  return (
    // La clave cambia con cada alta: el formulario queda limpio para la siguiente persona.
    <form key={state?.ok ? state.data.id : 'nuevo'} action={action} className="grid gap-4">
      <Field label="Nombre" htmlFor="name" error={fieldError('name')}>
        <input name="name" autoComplete="off" className={controlClass} />
      </Field>
      <Field label="Correo" htmlFor="email" error={fieldError('email')}>
        <input name="email" type="email" autoComplete="off" className={controlClass} />
      </Field>
      <Field label="Rol" htmlFor="role" error={fieldError('role')}>
        <select name="role" defaultValue="SELLER" className={controlClass}>
          <option value="SELLER">Vendedor</option>
          <option value="ADMIN">Administrador</option>
        </select>
      </Field>
      <Field label="Salón" htmlFor="venueId">
        <select name="venueId" defaultValue={venues[0]?.id ?? ''} className={controlClass}>
          {venues.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Contraseña temporal (mínimo 10)" htmlFor="password" error={fieldError('password')}>
        <input name="password" type="text" autoComplete="off" className={controlClass} />
      </Field>
      <FormError message={error && !error.field ? error.message : null} />
      <Button type="submit" variant="outline" loading={pending}>
        {pending ? 'Agregando…' : 'Agregar usuario'}
      </Button>
    </form>
  )
}
