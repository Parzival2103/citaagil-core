'use client'

import Link from 'next/link'
import { useMaintenance } from '@/app/(app)/use-maintenance'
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
  const maintenance = useMaintenance()
  const title = forbidden
    ? 'No tienes permiso para ver esto'
    : maintenance
      ? 'Estamos actualizando Cita Ágil'
      : 'Ocurrió un error'
  return (
    <Page>
      <div role="alert" className="grid gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {maintenance && !forbidden ? (
          <p>Puedes consultar, pero no guardar cambios. Vuelve en unos minutos.</p>
        ) : null}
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
