'use client'

import Link from 'next/link'
import { FORBIDDEN_DIGEST } from '@/lib/errors'

export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  const forbidden = error.digest === FORBIDDEN_DIGEST
  return (
    <div role="alert" className="grid gap-3 p-6">
      <h2 className="text-lg font-semibold">
        {forbidden ? 'No tienes permiso para ver esto' : 'Ocurrió un error'}
      </h2>
      <div className="flex flex-wrap gap-2">
        {forbidden ? null : (
          <button
            type="button"
            onClick={() => retry()}
            className="inline-flex min-h-11 items-center border border-border-control px-3.5 font-semibold"
          >
            Reintentar
          </button>
        )}
        <Link
          href="/inicio"
          className="inline-flex min-h-11 items-center px-3.5 font-semibold text-primary-on-page"
        >
          Ir a Inicio
        </Link>
      </div>
    </div>
  )
}
