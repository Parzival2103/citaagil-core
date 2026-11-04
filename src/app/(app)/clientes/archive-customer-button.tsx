'use client'

import { useId, useState } from 'react'
import { Archive } from 'lucide-react'
import { submitFailureMessage } from '@/app/(app)/submit-failure'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-alert'
import { archiveCustomerAction } from './actions'

/** Archivar oculta al cliente de las listas: pide confirmación en línea antes (patrón de «Quitar bloqueo»). */
export function ArchiveCustomerButton({ id, name }: { id: string; name: string }) {
  const titleId = useId()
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

  if (!confirming) {
    return (
      <Button type="button" variant="destructive" onClick={() => setConfirming(true)}>
        <Archive aria-hidden="true" />
        Archivar
      </Button>
    )
  }
  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      className="grid w-full gap-2 rounded-md border border-destructive bg-card p-3"
    >
      <p id={titleId} className="font-semibold [overflow-wrap:anywhere]">
        ¿Archivar a {name}?
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="destructive" loading={pending} onClick={archive}>
          {pending ? 'Archivando…' : 'Sí, archivar'}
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
      <FormError message={error} />
    </div>
  )
}
