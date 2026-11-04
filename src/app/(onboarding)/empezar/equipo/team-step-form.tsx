'use client'

import { useActionState } from 'react'
import { UserPlus } from 'lucide-react'
import { useToast, withToast } from '@/components/toast'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { addTeamMemberAction } from './actions'
import { useFieldErrors } from '../use-field-errors'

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
  const { fieldError, onInput } = useFieldErrors(error)

  if (disabled) {
    return (
      <p className="rounded-card border border-border bg-muted/30 p-4 text-sm">
        Llegaste al tope de usuarios de tu plan. Archiva uno en Configuración para agregar otro.
      </p>
    )
  }

  return (
    // La clave cambia con cada alta: el formulario queda limpio para la siguiente persona.
    <form
      key={state?.ok ? state.data.id : 'nuevo'}
      action={action}
      onReset={(event) => event.preventDefault()}
      onInput={onInput}
      onChange={onInput}
      className="grid gap-4"
    >
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <Field label="Nombre" htmlFor="name" error={fieldError('name')}>
          <input
            name="name"
            autoComplete="off"
            placeholder="Ej. Ana López"
            className={controlClass}
          />
        </Field>
        <Field label="Correo" htmlFor="email" error={fieldError('email')}>
          <input
            name="email"
            type="email"
            autoComplete="off"
            placeholder="ejemplo@correo.com"
            className={controlClass}
          />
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
        <div className="md:col-span-2">
          <Field
            label="Contraseña temporal (mínimo 10)"
            htmlFor="password"
            error={fieldError('password')}
          >
            <input
              name="password"
              type="text"
              autoComplete="off"
              placeholder="Mínimo 10 caracteres"
              className={controlClass}
            />
          </Field>
        </div>
      </div>

      <FormError message={error && !error.field ? error.message : null} />
      <Button type="submit" variant="outline" loading={pending} className="w-full border-dashed">
        <UserPlus className="size-4" aria-hidden="true" />
        {pending ? 'Agregando…' : 'Agregar usuario'}
      </Button>
    </form>
  )
}
