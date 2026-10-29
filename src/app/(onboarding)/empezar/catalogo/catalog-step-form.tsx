'use client'

import { useActionState, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { saveCatalogStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'

export function CatalogStepForm({
  backHref,
  volver,
  children,
}: {
  backHref: string | null
  volver: boolean
  children: ReactNode
}) {
  const [state, action, pending] = useActionState(saveCatalogStepAction, null)
  const [count, setCount] = useState(1)
  const error = state && !state.ok ? state.error : null

  return (
    <form action={action} className="grid gap-5">
      {volver ? <input type="hidden" name="volver" value="inicio" /> : null}
      {Array.from({ length: count }, (_, i) => (
        <fieldset key={i} className="grid gap-3 rounded-card bg-muted/40 p-3">
          <legend className="px-1 text-sm font-medium">Renglón {i + 1}</legend>
          <Field label="Tipo" htmlFor={`itemKind-${i}`}>
            <select name="itemKind" defaultValue="package" className={controlClass}>
              <option value="package">Paquete</option>
              <option value="service">Servicio</option>
            </select>
          </Field>
          <Field label="Nombre" htmlFor={`itemName-${i}`}>
            <input name="itemName" className={controlClass} />
          </Field>
          <Field label="Precio (MXN)" htmlFor={`itemPrice-${i}`}>
            <input name="itemPrice" type="text" inputMode="decimal" placeholder="0.00" className={controlClass} />
          </Field>
        </fieldset>
      ))}
      <Button type="button" variant="outline" onClick={() => setCount((n) => n + 1)}>
        Agregar otro renglón
      </Button>
      <FormError message={error ? error.message : null} />
      <WizardFooter backHref={backHref}>
        {children}
        <Button type="submit" loading={pending} className="min-w-32">
          {pending ? 'Guardando…' : volver ? 'Guardar' : 'Continuar'}
        </Button>
      </WizardFooter>
    </form>
  )
}
