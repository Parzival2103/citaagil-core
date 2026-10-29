'use client'

import { Plus } from 'lucide-react'
import { useActionState, useRef, useState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { useToast, withToast } from '@/components/toast'
import { FormAlert } from '@/components/ui/form-alert'
import { Sheet } from '@/components/ui/sheet'
import { createUserAction } from './actions'

/** «Nuevo usuario»: alta en hoja modal; con éxito se cierra y sale el aviso flotante. */
export function NewUser({ venues }: { venues: { id: string; name: string }[] }) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(createUserAction, toast, 'Usuario creado'),
    null,
  )
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(state)
  const nameRef = useRef<HTMLInputElement>(null)
  if (state !== seen) {
    setSeen(state)
    if (state?.ok) setOpen(false)
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus aria-hidden="true" />
          Nuevo usuario
        </Button>
      </div>
      <Sheet open={open} onOpenChange={setOpen} title="Nuevo usuario" initialFocus={nameRef}>
        <form onSubmit={submitWithoutReset(action)} className="grid gap-4">
          <Field label="Nombre" htmlFor="usuario-nombre">
            <input ref={nameRef} name="name" required className={controlClass} />
          </Field>
          <Field label="Correo" htmlFor="usuario-correo">
            <input name="email" type="email" required className={controlClass} />
          </Field>
          <Field label="Contraseña temporal (mínimo 10)" htmlFor="usuario-clave">
            <input name="password" type="text" minLength={10} required className={controlClass} />
          </Field>
          <Field label="Rol" htmlFor="usuario-rol">
            <select name="role" defaultValue="SELLER" className={controlClass}>
              <option value="SELLER">Vendedor</option>
              <option value="ADMIN">Administrador</option>
              <option value="OWNER">Propietario</option>
            </select>
          </Field>
          <Field label="% de comisión por defecto" htmlFor="usuario-comision">
            <input
              id="usuario-comision"
              name="defaultCommissionPercent"
              type="number"
              min={0}
              max={100}
              step={1}
              defaultValue={10}
              required
              className={controlClass}
            />
          </Field>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">
              Salones asignados (no aplica a propietario)
            </legend>
            {venues.map((v) => (
              <label key={v.id} className="flex min-h-11 items-center gap-2">
                <input type="checkbox" name="venueIds" value={v.id} className="size-5" />
                {v.name}
              </label>
            ))}
          </fieldset>
          <FormAlert tone="error" message={state && !state.ok ? state.error.message : null} />
          <Button type="submit" loading={pending} className="w-fit">
            {pending ? 'Creando…' : 'Crear usuario'}
          </Button>
        </form>
      </Sheet>
    </>
  )
}
