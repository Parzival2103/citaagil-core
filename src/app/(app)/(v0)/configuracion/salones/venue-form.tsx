'use client'

import { useActionState, useRef, useState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormAlert } from '@/components/ui/form-alert'
import { Sheet } from '@/components/ui/sheet'
import { createVenueAction } from './actions'

/** «Nuevo salón»: el alta vive en una hoja modal; con éxito se cierra y el aviso queda junto al botón. */
export function NewVenue() {
  const [state, action, pending] = useActionState(createVenueAction, null)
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
          Nuevo salón
        </Button>
        <FormAlert tone="success" message={state?.ok ? 'Salón creado' : null} />
      </div>
      <Sheet open={open} onOpenChange={setOpen} title="Nuevo salón" initialFocus={nameRef}>
        <form onSubmit={submitWithoutReset(action)} className="grid gap-4">
          <Field label="Nombre" htmlFor="salon-nombre">
            <input ref={nameRef} name="name" required className={controlClass} />
          </Field>
          <Field label="Capacidad (personas)" htmlFor="salon-capacidad">
            <input
              name="capacity"
              type="number"
              min={0}
              defaultValue={0}
              className={controlClass}
            />
          </Field>
          <Field
            label="Cómo se renta"
            htmlFor="salon-modo"
            hint="Los turnos se configuran al editar el salón (V1)."
          >
            <select name="occupancyMode" className={controlClass} defaultValue="FULL_DAY">
              <option value="FULL_DAY">Día completo</option>
              <option value="TIME_RANGE">Por horario</option>
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Montaje (min antes)" htmlFor="salon-montaje">
              <input
                name="bufferBeforeMin"
                type="number"
                min={0}
                defaultValue={0}
                className={controlClass}
              />
            </Field>
            <Field label="Limpieza (min después)" htmlFor="salon-limpieza">
              <input
                name="bufferAfterMin"
                type="number"
                min={0}
                defaultValue={0}
                className={controlClass}
              />
            </Field>
          </div>
          <FormAlert tone="error" message={state && !state.ok ? state.error.message : null} />
          <Button type="submit" loading={pending} className="w-fit">
            {pending ? 'Creando…' : 'Crear salón'}
          </Button>
        </form>
      </Sheet>
    </>
  )
}
