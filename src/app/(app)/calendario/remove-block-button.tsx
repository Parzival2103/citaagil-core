'use client'

import { useId, useState } from 'react'
import { submitFailureMessage } from '@/app/(app)/submit-failure'
import { Button } from '@/components/ui/button'
import { removeAdminBlockAction } from './actions'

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
        <Button type="button" variant="destructive" onClick={() => setConfirming(true)}>
          Quitar bloqueo
        </Button>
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
      void submitFailureMessage().then(setError)
    } finally {
      setPending(false)
    }
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="mt-2 rounded-md border border-destructive bg-card p-3"
    >
      <p id={titleId} className="font-semibold">
        ¿Quitar este bloqueo?
      </p>
      <p id={descId} className="mt-1 [overflow-wrap:anywhere]">
        {summary}. La fecha queda libre para apartar.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button type="button" variant="destructive" disabled={pending} onClick={remove}>
          {pending ? 'Quitando…' : 'Sí, quitar bloqueo'}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => setConfirming(false)}
        >
          No, conservar
        </Button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
