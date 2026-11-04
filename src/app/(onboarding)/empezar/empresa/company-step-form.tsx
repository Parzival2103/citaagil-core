'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { ImagePlus } from 'lucide-react'
import { previewAppearanceAction } from '@/app/(app)/(v0)/configuracion/apariencia/actions'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { cn } from 'cn'
import { saveCompanyStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'
import { useFieldErrors } from '../use-field-errors'
import { withSubmitFailure } from '@/app/(app)/submit-failure'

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

const SCHEMES = [
  { value: 'LIGHT', label: 'Claro', hint: 'Interfaz clara y moderna' },
  { value: 'DARK', label: 'Oscuro', hint: 'Interfaz oscura' },
] as const

export function CompanyStepForm({ backHref, appearance, timeZone, timeZoneLocked, zones }: Props) {
  const [state, action, pending] = useActionState(withSubmitFailure(saveCompanyStepAction), null)
  const [color, setColor] = useState(appearance.primaryColor.toLowerCase())
  const [scheme, setScheme] = useState(appearance.menuScheme)
  const [fileName, setFileName] = useState<string | null>(null)
  const [, previewAction] = useActionState(withSubmitFailure(previewAppearanceAction), null)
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
  const { fieldError, onInput } = useFieldErrors(error)

  return (
    <>
      <form ref={previewForm} action={previewAction} hidden>
        <input type="hidden" name="primaryColor" value={color} />
        <input type="hidden" name="menuScheme" value={scheme} />
      </form>
      <form
        action={action}
        onReset={(event) => event.preventDefault()}
        onInput={onInput}
        onChange={onInput}
        className="flex flex-1 flex-col gap-5"
      >
        <div className="grid gap-5 md:grid-cols-2 md:items-start">
          <Field label="Nombre de empresa" htmlFor="name" error={fieldError('name')}>
            <input
              name="name"
              defaultValue={appearance.name}
              autoComplete="organization"
              placeholder="Ej. Salones Asociados S.A de C.V"
              className={controlClass}
            />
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
                <p className="flex min-h-11 items-center text-base">{timeZone}</p>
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

          <div className="grid content-start gap-1.5">
            <label htmlFor="primaryColor" className="text-sm font-medium">
              Color principal
            </label>
            <div className="flex items-center gap-3">
              <input
                id="primaryColor"
                name="primaryColor"
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                className="h-11 w-20 cursor-pointer rounded-control border-[1.5px] border-border-control bg-card p-1"
              />
              <span className="font-mono text-sm text-muted-foreground">{color}</span>
            </div>
            {fieldError('primaryColor') ? (
              <p className="text-sm text-destructive">{fieldError('primaryColor')}</p>
            ) : null}
          </div>

          <fieldset className="grid content-start gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">Esquema</legend>
            <div className="grid grid-cols-2 gap-2">
              {SCHEMES.map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    'flex min-h-14 cursor-pointer items-center gap-2.5 rounded-control border-[1.5px] px-3 py-2 transition-colors',
                    scheme === option.value
                      ? 'border-primary bg-primary/5'
                      : 'border-border-control hover:bg-muted/40',
                  )}
                >
                  <input
                    type="radio"
                    name="menuScheme"
                    value={option.value}
                    checked={scheme === option.value}
                    onChange={() => setScheme(option.value)}
                    className="size-5 shrink-0"
                  />
                  <span className="grid">
                    <span className="text-sm font-medium">{option.label}</span>
                    <span className="text-xs text-muted-foreground">{option.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-2 md:col-span-2">
            <span className="text-sm font-medium">Logo (opcional)</span>
            <div className="flex flex-wrap items-center gap-3">
              <label
                htmlFor="logo"
                className="flex min-h-16 flex-1 cursor-pointer items-center gap-3 rounded-control border-[1.5px] border-dashed border-border-control bg-muted/30 px-4 py-3 transition-colors hover:bg-muted/50 focus-within:ring-[3px] focus-within:ring-primary-on-page/40"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                  <ImagePlus className="size-5" aria-hidden="true" />
                </span>
                <span className="grid min-w-0">
                  <span className="truncate text-sm font-medium">
                    {fileName ?? 'Seleccionar archivo'}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {fileName ? 'Toca para cambiarlo' : 'Sin archivos seleccionados · PNG o JPEG'}
                  </span>
                </span>
              </label>
              <input
                id="logo"
                name="logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => setFileName(event.target.files?.[0]?.name ?? null)}
                className="sr-only"
              />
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
            </div>
            <p className="text-[0.8125rem] text-muted-foreground">
              Usa PNG o JPEG para que salga en recibos y contratos.
            </p>
          </div>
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
