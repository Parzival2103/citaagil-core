'use client'

import Link from 'next/link'
import { Page } from '@/components/layout/page'
import { Button, buttonVariants } from '@/components/ui/button'
import { FORBIDDEN_DIGEST } from '@/lib/errors'
import { cn } from 'cn'

export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  const forbidden = error.digest === FORBIDDEN_DIGEST
  return (
    <Page>
      <div role="alert" className="grid gap-3">
        <h2 className="text-lg font-semibold">
          {forbidden ? 'No tienes permiso para ver esto' : 'Ocurrió un error'}
        </h2>
        <div className="flex flex-wrap gap-2">
          {forbidden ? null : (
            <Button type="button" variant="outline" onClick={() => retry()}>
              Reintentar
            </Button>
          )}
          <Link
            href="/inicio"
            className={cn(buttonVariants({ variant: 'link' }), 'min-h-11 px-3.5')}
          >
            Ir a Inicio
          </Link>
        </div>
      </div>
    </Page>
  )
}
