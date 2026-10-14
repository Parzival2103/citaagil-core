'use client'

import { useActionState } from 'react'
import { archiveVenueAction } from './actions'

export function ArchiveVenueButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(() => archiveVenueAction(id), null)
  return (
    <form action={action} className="grid justify-items-end gap-1">
      {state && !state.ok ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 px-3 text-sm text-muted-foreground"
      >
        {pending ? 'Archivando…' : 'Archivar'}
      </button>
    </form>
  )
}
