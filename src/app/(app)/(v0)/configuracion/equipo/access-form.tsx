'use client'

import { useActionState, useId, useRef, useState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormAlert, FormError } from '@/components/ui/form-alert'
import { Sheet } from '@/components/ui/sheet'
import type { Role } from '@/lib/authz'
import { archiveUserAction, updateAccessAction } from './actions'

type Venue = { id: string; name: string }

export function UserAccessActions({
  userId,
  name,
  role,
  venueIds,
  venues,
  canArchive,
}: {
  userId: string
  name: string
  role: Role
  venueIds: string[]
  venues: Venue[]
  canArchive: boolean
}) {
  const [editOpen, setEditOpen] = useState(false)
  const [updateState, updateAction, updatePending] = useActionState(updateAccessAction, null)
  const [archiveState, archiveAction, archivePending] = useActionState(archiveUserAction, null)
  const [updateSeen, setUpdateSeen] = useState(updateState)
  const [archiveSeen, setArchiveSeen] = useState(archiveState)
  const [selectedRole, setSelectedRole] = useState<Role>(role)
  const [confirmingArchive, setConfirmingArchive] = useState(false)
  const roleRef = useRef<HTMLSelectElement>(null)
  const archiveTitleId = useId()

  if (updateState !== updateSeen) {
    setUpdateSeen(updateState)
    if (updateState?.ok) setEditOpen(false)
  }

  if (archiveState !== archiveSeen) {
    setArchiveSeen(archiveState)
    if (archiveState?.ok) setConfirmingArchive(false)
  }

  const isOwner = selectedRole === 'OWNER'

  return (
    <div className="mt-3 grid gap-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setSelectedRole(role)
            setEditOpen(true)
          }}
          aria-label={`Editar acceso de ${name}`}
        >
          Editar acceso
        </Button>
        <FormAlert
          tone="success"
          message={updateState?.ok && !editOpen ? 'Acceso guardado' : null}
        />
        <FormAlert tone="success" message={archiveState?.ok ? 'Usuario archivado' : null} />
      </div>
      <Sheet
        open={editOpen}
        onOpenChange={(next) => {
          setEditOpen(next)
          if (!next) setSelectedRole(role)
        }}
        title={name}
        initialFocus={roleRef}
      >
        <form onSubmit={submitWithoutReset(updateAction)} className="grid gap-4">
          <input type="hidden" name="userId" value={userId} />
          <Field label="Rol" htmlFor={`acceso-${userId}-rol`}>
            <select
              ref={roleRef}
              id={`acceso-${userId}-rol`}
              name="role"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as Role)}
              className={controlClass}
            >
              <option value="OWNER">Propietario</option>
              <option value="ADMIN">Administrador</option>
              <option value="SELLER">Vendedor</option>
            </select>
          </Field>
          {isOwner ? (
            <p className="text-sm text-muted-foreground">
              Ve todos los salones, también los que se creen después.
            </p>
          ) : (
            <>
              <fieldset className="grid gap-2">
                <legend className="text-sm font-medium">Salones</legend>
                {venues.map((v) => (
                  <label key={v.id} className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      name="venueId"
                      value={v.id}
                      defaultChecked={venueIds.includes(v.id)}
                      className="size-5"
                    />
                    {v.name}
                  </label>
                ))}
              </fieldset>
              <p className="text-sm text-muted-foreground">Sin salones no ve reservas ni cobros.</p>
            </>
          )}
          <FormAlert
            tone="error"
            message={updateState && !updateState.ok ? updateState.error.message : null}
          />
          <Button type="submit" loading={updatePending} className="w-fit">
            {updatePending ? 'Guardando…' : 'Guardar acceso'}
          </Button>
        </form>
      </Sheet>
      {canArchive ? (
        confirmingArchive ? (
          <div
            role="alertdialog"
            aria-labelledby={archiveTitleId}
            className="grid gap-2 rounded-md border border-destructive bg-card p-3"
          >
            <p id={archiveTitleId} className="font-semibold [overflow-wrap:anywhere]">
              Archivar a {name}
            </p>
            <form onSubmit={submitWithoutReset(archiveAction)} className="grid gap-2">
              <input type="hidden" name="userId" value={userId} />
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
              <FormError
                message={archiveState && !archiveState.ok ? archiveState.error.message : null}
              />
            </form>
          </div>
        ) : (
          <Button
            type="button"
            variant="destructive"
            className="ml-auto"
            onClick={() => setConfirmingArchive(true)}
          >
            Archivar
          </Button>
        )
      ) : null}
    </div>
  )
}
