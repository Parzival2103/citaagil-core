'use client'

import { useState } from 'react'
import { submitFailureMessage } from '@/app/(app)/submit-failure'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/floating-dialog'
import { removeAdminBlockAction } from './actions'

/** Quitar un bloqueo lo borra (I-10): pide confirmación con resumen en una ventana al centro (C-12). */
export function RemoveBlockButton({
  occupancyId,
  summary,
}: {
  occupancyId: string
  summary: string
}) {
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setPending(true)
    setError(null)
    try {
      const result = await removeAdminBlockAction(occupancyId)
      if (!result.ok) setError(result.error.message)
      else setConfirming(false)
    } catch {
      void submitFailureMessage().then(setError)
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mt-1">
      <Button
        type="button"
        variant="destructive"
        onClick={() => {
          setError(null)
          setConfirming(true)
        }}
      >
        Quitar bloqueo
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="¿Quitar este bloqueo?"
        description={`${summary}. La fecha queda libre para apartar.`}
        confirmLabel="Sí, quitar bloqueo"
        pendingLabel="Quitando…"
        cancelLabel="No, conservar"
        destructive
        pending={pending}
        error={error}
        onConfirm={remove}
      />
    </div>
  )
}
