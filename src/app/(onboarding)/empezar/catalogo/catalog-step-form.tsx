'use client'

import { useActionState, useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { saveCatalogStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'
import { withSubmitFailure } from '@/app/(app)/submit-failure'

export function CatalogStepForm({
  backHref,
  volver,
  children,
}: {
  backHref: string | null
  volver: boolean
  children: ReactNode
}) {
  const [state, action, pending] = useActionState(withSubmitFailure(saveCatalogStepAction), null)
  const [count, setCount] = useState(1)
  const error = state && !state.ok ? state.error : null

  return (
    <form
      action={action}
      onReset={(event) => event.preventDefault()}
      className="flex flex-1 flex-col gap-5"
    >
      {volver ? <input type="hidden" name="volver" value="inicio" /> : null}
      <div className="grid gap-4">
        {Array.from({ length: count }, (_, i) => (
          <div
            key={i}
            role="group"
            aria-labelledby={`renglon-${i}`}
            className="grid gap-3 rounded-card border border-border bg-muted/20 p-4"
          >
            <p id={`renglon-${i}`} className="text-sm font-semibold">
              Renglón {i + 1}
            </p>
            <div className="grid gap-3 md:grid-cols-[minmax(0,12rem)_1fr_minmax(0,12rem)] md:items-start">
              <Field label="Tipo" htmlFor={`itemKind-${i}`}>
                <select name="itemKind" defaultValue="package" className={controlClass}>
                  <option value="package">Paquete</option>
                  <option value="service">Servicio</option>
                </select>
              </Field>
              <Field label="Nombre" htmlFor={`itemName-${i}`}>
                <input
                  name="itemName"
                  maxLength={120}
                  placeholder="Ej. Paquete XV + Banquete"
                  className={controlClass}
                />
              </Field>
              <Field label="Precio (MXN)" htmlFor={`itemPrice-${i}`}>
                <input
                  name="itemPrice"
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  className={controlClass}
                />
              </Field>
            </div>
          </div>
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full border-dashed"
        onClick={() => setCount((n) => n + 1)}
      >
        <Plus className="size-4" aria-hidden="true" />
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
