'use client'

import { useActionState, useId, useRef, useState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormAlert, FormError } from '@/components/ui/form-alert'
import { Sheet } from '@/components/ui/sheet'
import type { Role } from '@/lib/authz'
import { archiveUserAction, resetLinkAction, updateMemberAction } from './actions'

type Venue = { id: string; name: string }

export function UserAccessActions({
  userId,
  name,
  role,
  venueIds,
  venues,
  canArchive,
  commissionBps,
  phone,
}: {
  userId: string
  name: string
  role: Role
  venueIds: string[]
  venues: Venue[]
  canArchive: boolean
  commissionBps: number
  phone: string | null
}) {
  const [editOpen, setEditOpen] = useState(false)
  const [updateState, updateAction, updatePending] = useActionState(updateMemberAction, null)
  const [archiveState, archiveAction, archivePending] = useActionState(archiveUserAction, null)
  const [updateSeen, setUpdateSeen] = useState(updateState)
  const [archiveSeen, setArchiveSeen] = useState(archiveState)
  const [selectedRole, setSelectedRole] = useState<Role>(role)
  const [confirmingArchive, setConfirmingArchive] = useState(false)
  const [resetUrl, setResetUrl] = useState<string | null>(null)
  const [resetError, setResetError] = useState<string | null>(null)
  const [resetPending, setResetPending] = useState(false)
  const [copied, setCopied] = useState(false)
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
    <div className="relative shrink-0">
      <Button
        type="button"
        variant="outline"
        aria-label={`Editar acceso de ${name}`}
        onClick={() => {
          setSelectedRole(role)
          setEditOpen(true)
        }}
      >
        Editar
      </Button>
      <FormAlert tone="success" message={updateState?.ok && !editOpen ? 'Acceso guardado' : null} />
      <FormAlert tone="success" message={archiveState?.ok ? 'Usuario archivado' : null} />
      <Sheet
        open={editOpen}
        onOpenChange={(next) => {
          setEditOpen(next)
          if (!next) {
            setSelectedRole(role)
            setResetUrl(null)
            setResetError(null)
            setCopied(false)
          }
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
          <Field label="Comisión por defecto (%)" htmlFor={`acceso-${userId}-comision`}>
            <input
              id={`acceso-${userId}-comision`}
              name="defaultCommissionPercent"
              type="number"
              min={0}
              max={100}
              step={1}
              required
              defaultValue={commissionBps / 100}
              className={controlClass}
            />
          </Field>
          <Field label="Teléfono de aviso" htmlFor={`acceso-${userId}-telefono`}>
            <input
              id={`acceso-${userId}-telefono`}
              name="phone"
              inputMode="numeric"
              defaultValue={phone ?? ''}
              placeholder="10 dígitos"
              className={controlClass}
            />
          </Field>
          {phone ? null : (
            <p className="text-sm">Sin teléfono: no recibirá avisos de citas por WhatsApp.</p>
          )}
          <FormAlert
            tone="error"
            message={updateState && !updateState.ok ? updateState.error.message : null}
          />
          <Button type="submit" loading={updatePending} className="w-full">
            {updatePending ? 'Guardando…' : 'Guardar usuario'}
          </Button>
        </form>
        <div className="mt-2 grid gap-2">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            loading={resetPending}
            onClick={async () => {
              setResetPending(true)
              setResetError(null)
              setCopied(false)
              try {
                const result = await resetLinkAction(userId)
                if (result.ok) setResetUrl(result.data.url)
                else setResetError(result.error.message)
              } catch {
                setResetError(
                  'No se pudo generar el enlace. Revisa tu conexión e inténtalo de nuevo.',
                )
              } finally {
                setResetPending(false)
              }
            }}
          >
            {resetPending ? 'Generando…' : 'Generar enlace de recuperación'}
          </Button>
          {resetUrl ? (
            <>
              <p className="text-sm text-muted-foreground">
                Vale una sola vez y caduca en 30 minutos. Cópialo y entrégalo en privado.
              </p>
              <input
                readOnly
                value={resetUrl}
                aria-label="Enlace de recuperación"
                className={controlClass}
                onFocus={(e) => e.currentTarget.select()}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={async () => {
                  await navigator.clipboard.writeText(resetUrl)
                  setCopied(true)
                }}
              >
                {copied ? 'Copiado' : 'Copiar enlace'}
              </Button>
            </>
          ) : null}
          <FormError message={resetError} />
        </div>
        {canArchive && !confirmingArchive ? (
          <Button
            type="button"
            variant="destructive"
            className="mt-2 w-full"
            onClick={() => setConfirmingArchive(true)}
          >
            Archivar
          </Button>
        ) : null}
        {canArchive && confirmingArchive ? (
          <div
            role="alertdialog"
            aria-labelledby={archiveTitleId}
            className="mt-2 grid gap-2 rounded-md border border-destructive bg-card p-3"
          >
            <p id={archiveTitleId} className="font-semibold [overflow-wrap:anywhere]">
              Archivar a {name}
            </p>
            <form onSubmit={submitWithoutReset(archiveAction)} className="grid gap-2">
              <input type="hidden" name="userId" value={userId} />
              <Button
                type="submit"
                variant="destructive"
                className="w-full"
                loading={archivePending}
              >
                {archivePending ? 'Archivando…' : 'Sí, archivar'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={archivePending}
                onClick={() => setConfirmingArchive(false)}
              >
                No, conservar
              </Button>
              <FormError
                message={archiveState && !archiveState.ok ? archiveState.error.message : null}
              />
            </form>
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
