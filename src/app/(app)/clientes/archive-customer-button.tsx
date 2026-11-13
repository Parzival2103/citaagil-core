'use client'

import { useState } from 'react'
import { Archive } from 'lucide-react'
import { submitFailureMessage } from '@/app/(app)/submit-failure'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/floating-dialog'
import { archiveCustomerAction } from './actions'

/** Archivar oculta al cliente de las listas: pide confirmación en una ventana al centro antes. */
export function ArchiveCustomerButton({ id, name }: { id: string; name: string }) {
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function archive() {
    setPending(true)
    setError(null)
    try {
      const result = await archiveCustomerAction(id)
      if (result && !result.ok) setError(result.error.message)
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
        onClick={() => {
          setError(null)
          setConfirming(true)
        }}
      >
        <Archive aria-hidden="true" />
        Archivar
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`¿Archivar a ${name}?`}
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
