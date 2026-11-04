'use client'

import { useId, useState } from 'react'
import { submitFailureMessage } from '@/app/(app)/submit-failure'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-alert'
import { archiveVenueAction } from './actions'

/** Archivar vive en la hoja de edición, debajo de guardar. Pide confirmación antes de enviar. */
export function ArchiveVenueButton({ id, name }: { id: string; name: string }) {
  const titleId = useId()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function archive() {
    setPending(true)
    setError(null)
    try {
      const result = await archiveVenueAction(id)
      if (result && !result.ok) setError(result.error.message)
      else setConfirming(false)
    } catch {
      void submitFailureMessage().then(setError)
    } finally {
      setPending(false)
    }
  }

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="destructive"
        className="mt-2 w-full"
        onClick={() => setConfirming(true)}
      >
        Archivar
      </Button>
    )
  }

  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      className="mt-2 grid gap-2 rounded-md border border-destructive bg-card p-3"
    >
      <p id={titleId} className="font-semibold [overflow-wrap:anywhere]">
        ¿Archivar {name}?
      </p>
      <Button
        type="button"
        variant="destructive"
        className="w-full"
        loading={pending}
        onClick={archive}
      >
        {pending ? 'Archivando…' : 'Sí, archivar'}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={pending}
        onClick={() => setConfirming(false)}
      >
        No, conservar
      </Button>
      <FormError message={error} />
    </div>
  )
}
