'use client'

import { useActionState, useState } from 'react'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/form-message'
import { controlClass } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Result } from '@/lib/result'
import { previewAppearanceAction, resetAppearanceAction, saveAppearanceAction } from './actions'

type Modules = {
  commissions: boolean
  expenses: boolean
  notifications: boolean
  documents: boolean
}

type Appearance = {
  name: string
  primaryColor: string
  menuScheme: 'LIGHT' | 'DARK'
  logoSrc: string | null
}

type Notice = 'save' | 'preview' | 'reset'

const MODULES: { key: keyof Modules; label: string }[] = [
  { key: 'commissions', label: 'Comisiones' },
  { key: 'expenses', label: 'Gastos' },
  { key: 'notifications', label: 'Notificaciones' },
  { key: 'documents', label: 'Documentos' },
]

export function AppearanceForm({
  appearance,
  modules,
}: {
  appearance: Appearance
  modules: Modules
}) {
  const [notice, setNotice] = useState<Notice | null>(null)
  const [previewState, previewAction, previewPending] = useActionState(
    async (prev: Result<null> | null, fd: FormData) => {
      const result = await previewAppearanceAction(prev, fd)
      setNotice('preview')
      return result
    },
    null,
  )
  const [saveState, saveAction, savePending] = useActionState(
    async (prev: Result<null> | null, fd: FormData) => {
      const result = await saveAppearanceAction(prev, fd)
      setNotice('save')
      return result
    },
    null,
  )
  const [resetState, resetAction, resetPending] = useActionState(async () => {
    const result = await resetAppearanceAction()
    setNotice('reset')
    return result
  }, null)
  const busy = previewPending || savePending || resetPending
  const syncKey = [
    appearance.name,
    appearance.primaryColor,
    appearance.menuScheme,
    appearance.logoSrc ? 'logo' : '',
    String(modules.commissions),
    String(modules.expenses),
    String(modules.notifications),
    String(modules.documents),
  ].join('|')

  return (
    <div className="grid gap-4">
      <AppearanceFields
        key={syncKey}
        appearance={appearance}
        modules={modules}
        previewAction={previewAction}
        saveAction={saveAction}
        busy={busy}
      />
      {notice === 'preview' && previewState && !previewState.ok ? (
        <FormMessage state={previewState} />
      ) : null}
      {notice === 'save' ? <FormMessage state={saveState} /> : null}

      <form action={resetAction} className="grid gap-2">
        <p className="text-sm text-muted-foreground">
          Vuelve al color y al menú de producto. El nombre no cambia.
        </p>
        {notice === 'reset' && resetState && !resetState.ok ? (
          <FormMessage state={resetState} />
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
  modules,
  previewAction,
  saveAction,
  busy,
}: {
  appearance: Appearance
  modules: Modules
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
            Usa PNG o JPEG para que el logo salga en los recibos y contratos. Un logo WebP solo se
            ve en la app.
          </p>
        </div>

        <fieldset className="grid gap-1">
          <legend className="text-sm font-medium">Módulos</legend>
          <p className="text-sm text-muted-foreground">
            Oculta o muestra secciones del menú. Apagar Documentos también oculta la pestaña
            Documentos y bloquea las descargas; los recibos y contratos se siguen emitiendo.
          </p>
          {MODULES.map((module) => (
            <label key={module.key} className="flex min-h-11 items-center gap-3">
              <input type="hidden" name={module.key} value="false" />
              <input
                type="checkbox"
                name={module.key}
                value="true"
                defaultChecked={modules[module.key]}
                className="size-5"
              />
              {module.label}
            </label>
          ))}
        </fieldset>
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
