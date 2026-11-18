'use client'

import { RefreshCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'

const REFRESH_EVERY_MS = 15_000
/** 40 × 15 s = 10 minutos. Después se detiene para no consultar al proveedor sin fin. */
const REFRESH_LIMIT = 40

/**
 * Vuelve a pedir la página cada 15 s mientras el número espera el QR o arranca (diseño §4).
 * El servidor decide el estado: al conectar deja de montar este componente y el refresco se detiene.
 */
export function ConnectionRefresher({ label }: { label: string }) {
  const router = useRouter()
  const [ticks, setTicks] = useState(0)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    if (ticks >= REFRESH_LIMIT) return
    const timer = setTimeout(() => {
      setTicks((n) => n + 1)
      startTransition(() => router.refresh())
    }, REFRESH_EVERY_MS)
    return () => clearTimeout(timer)
  }, [ticks, router])

  const stopped = ticks >= REFRESH_LIMIT
  return (
    <div className="grid justify-items-center gap-2 text-center">
      <Button
        type="button"
        variant="outline"
        loading={pending}
        onClick={() => {
          setTicks(0)
          startTransition(() => router.refresh())
        }}
      >
        <RefreshCw aria-hidden="true" />
        {label}
      </Button>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {stopped
          ? 'Dejamos de actualizar solos. Toca el botón para revisar otra vez.'
          : 'Esta página se actualiza sola cada 15 segundos.'}
      </p>
    </div>
  )
}
