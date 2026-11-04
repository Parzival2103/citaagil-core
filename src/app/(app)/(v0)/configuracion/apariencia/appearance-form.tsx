'use client'

import { useActionState, useState } from 'react'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/toast'
import { FormError } from '@/components/ui/form-alert'
import { controlClass } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Result } from '@/lib/result'
import { previewAppearanceAction, resetAppearanceAction, saveAppearanceAction } from './actions'
import { withSubmitFailure } from '@/app/(app)/submit-failure'

type Appearance = {
  name: string
  primaryColor: string
  menuScheme: 'LIGHT' | 'DARK'
  logoSrc: string | null
}

type Notice = 'save' | 'preview' | 'reset'

export function AppearanceForm({
  appearance,
  documentsOn,
}: {
  appearance: Appearance
  documentsOn: boolean
}) {
  const toast = useToast()
  const [notice, setNotice] = useState<Notice | null>(null)
  const [previewState, previewAction, previewPending] = useActionState(
    withSubmitFailure(async (prev: Result<null> | null, fd: FormData) => {
      // `setNotice` va antes del envío: si no llega a responder, se muestra el error de esta acción.
      setNotice('preview')
      return previewAppearanceAction(prev, fd)
    }),
    null,
  )
  const [saveState, saveAction, savePending] = useActionState(
    withSubmitFailure(async (prev: Result<null> | null, fd: FormData) => {
      setNotice('save')
      const result = await saveAppearanceAction(prev, fd)
      if (result.ok) toast('Guardado')
      return result
    }),
    null,
  )
  const [resetState, resetAction, resetPending] = useActionState(
    withSubmitFailure(async (_prev: Result<null> | null) => {
      setNotice('reset')
      return resetAppearanceAction()
    }),
    null,
  )
  const busy = previewPending || savePending || resetPending
  const syncKey = [
    appearance.name,
    appearance.primaryColor,
    appearance.menuScheme,
    appearance.logoSrc ? 'logo' : '',
  ].join('|')

  return (
    <div className="grid gap-4">
      <AppearanceFields
        key={syncKey}
        appearance={appearance}
        documentsOn={documentsOn}
        previewAction={previewAction}
        saveAction={saveAction}
        busy={busy}
      />
      {notice === 'preview' && previewState && !previewState.ok ? (
        <FormError message={previewState.error.message} />
      ) : null}
      {notice === 'save' && saveState && !saveState.ok ? (
        <FormError message={saveState.error.message} />
      ) : null}

      <form action={resetAction} className="grid gap-2">
        <p className="text-sm text-muted-foreground">
          Vuelve al color y al menú de producto. El nombre no cambia.
        </p>
        {notice === 'reset' && resetState && !resetState.ok ? (
          <FormError message={resetState.error.message} />
        ) : null}
        <Button type="submit" disabled={busy} variant="outline" className="h-11 px-4">
          Restablecer
        </Button>
      </form>
    </div>
  )
}

function AppearanceFields({
  appearance,
  documentsOn,
  previewAction,
  saveAction,
  busy,
}: {
  appearance: Appearance
  documentsOn: boolean
  previewAction: (payload: FormData) => void
  saveAction: (payload: FormData) => void
  busy: boolean
}) {
  const [color, setColor] = useState(appearance.primaryColor.toLowerCase())
  const [scheme, setScheme] = useState(appearance.menuScheme)

  return (
    <>
      <form id="appearance-save" action={saveAction} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="name">Nombre</Label>
          <Input id="name" name="name" defaultValue={appearance.name} className="h-11 text-base" />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="primaryColor">Color principal</Label>
          <input
            id="primaryColor"
            name="primaryColor"
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="h-11 w-20 cursor-pointer rounded-control border-[1.5px] border-border-control bg-card p-1"
          />
        </div>

        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">Esquema</legend>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name="menuScheme"
              value="LIGHT"
              checked={scheme === 'LIGHT'}
              onChange={() => setScheme('LIGHT')}
              className="size-5"
            />
            Claro
          </label>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="radio"
              name="menuScheme"
              value="DARK"
              checked={scheme === 'DARK'}
              onChange={() => setScheme('DARK')}
              className="size-5"
            />
            Oscuro
          </label>
        </fieldset>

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

        <div className="grid gap-2">
          <Label htmlFor="logo">Logo</Label>
          <input
            id="logo"
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className={`${controlClass} cursor-pointer py-0 file:mr-3 file:min-h-11 file:cursor-pointer file:border-0 file:bg-muted file:px-3 file:text-foreground`}
          />
          <p className="text-sm text-muted-foreground">
            {documentsOn
              ? 'Usa PNG o JPEG para que el logo salga en los recibos y contratos. Un logo WebP solo se ve en la app.'
              : 'Usa PNG o JPEG. Un logo WebP solo se ve en la app.'}
          </p>
        </div>
      </form>

      <div className="flex flex-wrap gap-2">
        <form action={previewAction}>
          <input type="hidden" name="primaryColor" value={color} />
          <input type="hidden" name="menuScheme" value={scheme} />
          <Button type="submit" disabled={busy} variant="outline" className="h-11 px-4">
            Vista previa
          </Button>
        </form>
        <Button type="submit" form="appearance-save" disabled={busy} className="h-11 px-4">
          Guardar
        </Button>
      </div>
    </>
  )
}
