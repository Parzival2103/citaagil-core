'use client'

import { useState } from 'react'
import { submitFailureMessage } from '@/app/(app)/submit-failure'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/floating-dialog'
import { archiveVenueAction } from './actions'

/** Archivar vive en la hoja de edición, debajo de guardar. Pide confirmación en una ventana al centro. */
export function ArchiveVenueButton({ id, name }: { id: string; name: string }) {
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

  return (
    <>
      <Button
        type="button"
        variant="destructive"
        className="mt-2 w-full"
        onClick={() => {
          setError(null)
          setConfirming(true)
        }}
      >
        Archivar
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`¿Archivar ${name}?`}
        confirmLabel="Sí, archivar"
        pendingLabel="Archivando…"
        cancelLabel="No, conservar"
        destructive
        pending={pending}
        error={error}
        onConfirm={archive}
      />
    </>
  )
}
