'use client'

import { Plus } from 'lucide-react'
import { useActionState, useId, useRef, useState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { useToast, withToast } from '@/components/toast'
import { FormAlert } from '@/components/ui/form-alert'
import { Sheet } from '@/components/ui/sheet'
import type { Cents } from '@/lib/money'
import {
  archiveCatalogItemAction,
  createCatalogItemAction,
  updateCatalogItemAction,
} from './actions'

type Kind = 'package' | 'service'

const LABEL: Record<
  Kind,
  { item: string; new: string; create: string; created: string; saved: string; archived: string }
> = {
  package: {
    item: 'paquete',
    new: 'Nuevo paquete',
    create: 'Crear paquete',
    created: 'Paquete creado',
    saved: 'Paquete guardado',
    archived: 'Paquete archivado',
  },
  service: {
    item: 'servicio',
    new: 'Nuevo servicio',
    create: 'Crear servicio',
    created: 'Servicio creado',
    saved: 'Servicio guardado',
    archived: 'Servicio archivado',
  },
}

function centsToInput(cents: Cents): string {
  const negative = cents < 0n
  const abs = negative ? -cents : cents
  const whole = abs / 100n
  const frac = (abs % 100n).toString().padStart(2, '0')
  return `${negative ? '-' : ''}${whole}.${frac}`
}

export function NewCatalogItem({
  kind,
  variant = 'default',
}: {
  kind: Kind
  variant?: 'default' | 'outline'
}) {
  const labels = LABEL[kind]
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(createCatalogItemAction, toast, labels.created),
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
      <div className="inline-flex shrink-0 items-center gap-2">
        <Button type="button" variant={variant} onClick={() => setOpen(true)}>
          <Plus aria-hidden="true" />
          {labels.new}
        </Button>
      </div>
      <Sheet open={open} onOpenChange={setOpen} title={labels.new} initialFocus={nameRef}>
        <form onSubmit={submitWithoutReset(action)} className="grid gap-4">
          <input type="hidden" name="kind" value={kind} />
          <Field label="Nombre" htmlFor={`${kind}-nuevo-nombre`}>
            <input
              ref={nameRef}
              id={`${kind}-nuevo-nombre`}
              name="name"
              required
              className={controlClass}
            />
          </Field>
          <Field label="Precio" htmlFor={`${kind}-nuevo-precio`}>
            <input
              id={`${kind}-nuevo-precio`}
              name="price"
              required
              inputMode="decimal"
              placeholder="0.00"
              className={controlClass}
            />
          </Field>
          <FormAlert tone="error" message={state && !state.ok ? state.error.message : null} />
          <Button type="submit" loading={pending} className="w-fit">
            {pending ? 'Creando…' : labels.create}
          </Button>
        </form>
      </Sheet>
    </>
  )
}

export function CatalogItemActions({
  kind,
  id,
  name,
  price,
}: {
  kind: Kind
  id: string
  name: string
  price: Cents
}) {
  const labels = LABEL[kind]
  const [editOpen, setEditOpen] = useState(false)
  const toast = useToast()
  const [updateState, updateAction, updatePending] = useActionState(
    withToast(updateCatalogItemAction, toast, labels.saved),
    null,
  )
  const [archiveState, archiveAction, archivePending] = useActionState(
    archiveCatalogItemAction,
    null,
  )
  const [confirmingArchive, setConfirmingArchive] = useState(false)
  const archiveTitleId = useId()
  const [updateSeen, setUpdateSeen] = useState(updateState)
  const nameRef = useRef<HTMLInputElement>(null)

  if (updateState !== updateSeen) {
    setUpdateSeen(updateState)
    if (updateState?.ok) setEditOpen(false)
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={() => setEditOpen(true)}>
          Editar
        </Button>
        {confirmingArchive ? null : (
          <Button
            type="button"
            variant="destructive"
            className="ml-auto"
            onClick={() => setConfirmingArchive(true)}
          >
            Archivar
          </Button>
        )}
      </div>
      <Sheet open={editOpen} onOpenChange={setEditOpen} title={name} initialFocus={nameRef}>
        <form onSubmit={submitWithoutReset(updateAction)} className="grid gap-4">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <Field label="Nombre" htmlFor={`${kind}-${id}-nombre`}>
            <input
              ref={nameRef}
              id={`${kind}-${id}-nombre`}
              name="name"
              required
              defaultValue={name}
              className={controlClass}
            />
          </Field>
          <Field label="Precio" htmlFor={`${kind}-${id}-precio`}>
            <input
              id={`${kind}-${id}-precio`}
              name="price"
              required
              inputMode="decimal"
              defaultValue={centsToInput(price)}
              className={controlClass}
            />
          </Field>
          <FormAlert
            tone="error"
            message={updateState && !updateState.ok ? updateState.error.message : null}
          />
          <Button type="submit" loading={updatePending} className="w-fit">
            {updatePending ? 'Guardando…' : 'Guardar'}
          </Button>
        </form>
      </Sheet>
      {confirmingArchive ? (
        <div
          role="alertdialog"
          aria-labelledby={archiveTitleId}
          className="grid gap-2 rounded-md border border-destructive bg-card p-3"
        >
          <p id={archiveTitleId} className="font-semibold [overflow-wrap:anywhere]">
            ¿Archivar {name}?
          </p>
          <form onSubmit={submitWithoutReset(archiveAction)} className="grid gap-2">
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="id" value={id} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="destructive" loading={archivePending}>
                {archivePending ? 'Archivando…' : 'Sí, archivar'}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={archivePending}
                onClick={() => setConfirmingArchive(false)}
              >
                No, conservar
              </Button>
            </div>
            <FormAlert
              tone="error"
              message={archiveState && !archiveState.ok ? archiveState.error.message : null}
            />
          </form>
        </div>
      ) : null}
    </div>
  )
}
