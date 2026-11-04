'use client'

import Link from 'next/link'
import { Button, buttonVariants } from '@/components/ui/button'
import { FORBIDDEN_DIGEST } from '@/lib/errors'
import { cn } from 'cn'

export default function OnboardingError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  const forbidden = error.digest === FORBIDDEN_DIGEST
  return (
    <main
      role="alert"
      className="mx-auto grid min-h-dvh w-full max-w-lg place-content-center gap-3 px-4 text-center"
    >
      <h1 className="text-2xl font-semibold tracking-tight">
        {forbidden ? 'No tienes permiso para ver esto' : 'Ocurrió un error'}
      </h1>
      <p className="text-sm text-muted-foreground">
        {forbidden
          ? 'Este paso solo lo hace el Propietario.'
          : 'Lo que ya guardaste sigue guardado.'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {forbidden ? null : (
          <Button type="button" variant="outline" onClick={() => retry()}>
            Reintentar
          </Button>
        )}
        <Link href="/inicio" className={cn(buttonVariants({ variant: 'link' }), 'min-h-11 px-3.5')}>
          Ir a Inicio
        </Link>
      </div>
    </main>
  )
}
