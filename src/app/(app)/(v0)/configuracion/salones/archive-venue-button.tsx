'use client'

import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-alert'
import { archiveVenueAction } from './actions'

/** Archivar un salón pide confirmación en línea antes de enviar. */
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
      setError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setPending(false)
    }
  }

  if (!confirming) {
    return (
      <Button type="button" variant="outline" className="mt-2" onClick={() => setConfirming(true)}>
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
