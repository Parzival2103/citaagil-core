'use client'

import { FORBIDDEN_DIGEST } from '@/lib/errors'

export default function AppError({ error }: { error: Error & { digest?: string } }) {
  const forbidden = error.digest === FORBIDDEN_DIGEST
  return (
    <div role="alert" className="p-6">
      <h2 className="font-semibold">
        {forbidden ? 'No tienes permiso para ver esto' : 'Ocurrió un error'}
      </h2>
    </div>
  )
}
