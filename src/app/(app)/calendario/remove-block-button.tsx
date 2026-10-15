'use client'

import { useState } from 'react'
import { removeAdminBlockAction } from './actions'

export function RemoveBlockButton({ occupancyId }: { occupancyId: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="mt-1">
      <button
        type="button"
        disabled={pending}
        onClick={async () => {
          setPending(true)
          setError(null)
          const result = await removeAdminBlockAction(occupancyId)
          setPending(false)
          if (!result.ok) setError(result.error.message)
        }}
        className="inline-flex min-h-11 items-center border border-destructive px-3 text-destructive disabled:opacity-100"
      >
        {pending ? 'Quitando…' : 'Quitar bloqueo'}
      </button>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
