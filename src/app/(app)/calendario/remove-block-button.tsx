'use client'

import { useId, useState } from 'react'
import { removeAdminBlockAction } from './actions'

const dangerButton =
  'inline-flex min-h-11 items-center border border-destructive px-3 text-destructive disabled:opacity-100'
const plainButton =
  'inline-flex min-h-11 items-center border border-border bg-card px-3 disabled:opacity-100'

/** Quitar un bloqueo lo borra (I-10): pide confirmación con resumen antes (C-12). */
export function RemoveBlockButton({
  occupancyId,
  summary,
}: {
  occupancyId: string
  summary: string
}) {
  const titleId = useId()
  const descId = useId()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!confirming) {
    return (
      <div className="mt-1">
        <button type="button" onClick={() => setConfirming(true)} className={dangerButton}>
          Quitar bloqueo
        </button>
      </div>
    )
  }

  async function remove() {
    setPending(true)
    setError(null)
    try {
      const result = await removeAdminBlockAction(occupancyId)
      if (!result.ok) setError(result.error.message)
    } catch {
      setError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="mt-2 border border-destructive bg-card p-3"
    >
      <p id={titleId} className="font-semibold">
        ¿Quitar este bloqueo?
      </p>
      <p id={descId} className="mt-1 break-words">
        {summary}. La fecha queda libre para apartar.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={remove} className={dangerButton}>
          {pending ? 'Quitando…' : 'Sí, quitar bloqueo'}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirming(false)}
          className={plainButton}
        >
          No, conservar
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
