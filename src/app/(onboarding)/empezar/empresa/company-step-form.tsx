'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { previewAppearanceAction } from '@/app/(app)/(v0)/configuracion/apariencia/actions'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { saveCompanyStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'

type Props = {
  backHref: string | null
  appearance: {
    name: string
    primaryColor: string
    menuScheme: 'LIGHT' | 'DARK'
    logoSrc: string | null
  }
  timeZone: string
  timeZoneLocked: boolean
  zones: { value: string; label: string }[]
}

export function CompanyStepForm({ backHref, appearance, timeZone, timeZoneLocked, zones }: Props) {
  const [state, action, pending] = useActionState(saveCompanyStepAction, null)
  const [color, setColor] = useState(appearance.primaryColor.toLowerCase())
  const [scheme, setScheme] = useState(appearance.menuScheme)
  const [, previewAction] = useActionState(previewAppearanceAction, null)
  const previewForm = useRef<HTMLFormElement>(null)
  const first = useRef(true)

  // Vista previa viva: cada cambio de color o esquema pinta la pantalla con la cookie de vista previa.
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    previewForm.current?.requestSubmit()
  }, [color, scheme])

  const error = state && !state.ok ? state.error : null
  const fieldError = (field: string) => (error?.field === field ? error.message : null)

  return (
    <>
      <form ref={previewForm} action={previewAction} hidden>
        <input type="hidden" name="primaryColor" value={color} />
        <input type="hidden" name="menuScheme" value={scheme} />
      </form>
      <form action={action} className="grid gap-5">
        <Field label="Nombre comercial" htmlFor="name" error={fieldError('name')}>
          <input name="name" defaultValue={appearance.name} autoComplete="organization" className={controlClass} />
        </Field>

        <Field
          label="Zona horaria"
          htmlFor="timeZone"
          error={fieldError('timeZone')}
          hint={
            timeZoneLocked
              ? 'Fija desde la primera reserva.'
              : 'Se fija al apartar la primera fecha.'
          }
        >
          {timeZoneLocked ? (
            <div className="grid gap-1">
              <input type="hidden" name="timeZone" value={timeZone} />
              <p className="min-h-11 content-center text-base">{timeZone}</p>
            </div>
          ) : (
            <select name="timeZone" defaultValue={timeZone} className={controlClass}>
              {zones.map((zone) => (
                <option key={zone.value} value={zone.value}>
                  {zone.label}
                </option>
              ))}
            </select>
          )}
        </Field>

        <div className="grid gap-1.5">
          <label htmlFor="primaryColor" className="text-sm font-medium">
            Color principal
          </label>
          <input
            id="primaryColor"
            name="primaryColor"
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="h-11 w-20 cursor-pointer rounded-control border-[1.5px] border-border-control bg-card p-1"
          />
          {fieldError('primaryColor') ? (
            <p className="text-sm text-destructive">{fieldError('primaryColor')}</p>
          ) : null}
        </div>

        <fieldset className="grid gap-1">
          <legend className="text-sm font-medium">Esquema</legend>
          {(['LIGHT', 'DARK'] as const).map((value) => (
            <label key={value} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="menuScheme"
                value={value}
                checked={scheme === value}
                onChange={() => setScheme(value)}
                className="size-5"
              />
              {value === 'LIGHT' ? 'Claro' : 'Oscuro'}
            </label>
          ))}
        </fieldset>

        <div className="grid gap-1.5">
          <label htmlFor="logo" className="text-sm font-medium">
            Logo (opcional)
          </label>
          {appearance.logoSrc ? (
            <Image
              src={appearance.logoSrc}
              alt="Logo actual"
              width={256}
              height={64}
              unoptimized
              className="h-16 w-auto max-w-full object-contain"
            />
          ) : null}
          <input
            id="logo"
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className={`${controlClass} cursor-pointer py-0 file:mr-3 file:min-h-11 file:cursor-pointer file:border-0 file:bg-muted file:px-3 file:text-foreground`}
          />
          <p className="text-sm text-muted-foreground">
            Usa PNG o JPEG para que salga en recibos y contratos.
          </p>
        </div>

        <FormError message={error && !error.field ? error.message : null} />
        <WizardFooter backHref={backHref}>
          <Button type="submit" loading={pending} className="min-w-32">
            {pending ? 'Guardando…' : 'Continuar'}
          </Button>
        </WizardFooter>
      </form>
    </>
  )
}
