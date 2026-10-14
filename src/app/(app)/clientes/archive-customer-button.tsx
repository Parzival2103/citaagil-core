'use client'

import { useActionState } from 'react'
import { archiveCustomerAction } from './actions'

export function ArchiveCustomerButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(() => archiveCustomerAction(id), null)
  return (
    <form action={action} className="mt-4">
      {state && !state.ok ? (
        <p role="alert" className="text-destructive">
          {state.error.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 items-center px-3 text-sm text-muted-foreground"
      >
        {pending ? 'Archivando…' : 'Archivar'}
      </button>
    </form>
  )
}
