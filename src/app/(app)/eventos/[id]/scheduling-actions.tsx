'use client'

import { useRef, useState } from 'react'
import { formatMoney } from '@/lib/money'
import type { Result } from '@/lib/result'
import { cancelEventAction } from './actions'

export const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
export const primaryButton =
  'inline-flex min-h-11 w-fit items-center bg-primary px-3.5 font-semibold text-primary-foreground disabled:opacity-100'
const dangerButton =
  'inline-flex min-h-11 w-fit items-center border border-destructive px-3.5 text-destructive disabled:opacity-100'

/**
 * Envía un formulario a una Server Action y muestra su error. Con `idempotent`, añade la clave de
 * §5.5: se crea en el primer envío del formulario abierto, se reutiliza si hay que reintentar (un
 * fallo de red no duplica el efecto) y se renueva solo tras un éxito. No se genera al renderizar
 * para que el HTML del servidor y el del cliente coincidan.
 */
function useSubmit<T>(
  run: (fd: FormData) => Promise<Result<T>>,
  opts: { idempotent?: boolean } = {},
) {
  const keyRef = useRef<string | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function action(fd: FormData) {
    setPending(true)
    setError(null)
    if (opts.idempotent) {
      keyRef.current ??= crypto.randomUUID()
      fd.set('idempotencyKey', keyRef.current)
    }
    const result = await run(fd)
    setPending(false)
    if (result.ok) keyRef.current = null
    else setError(result.error.message)
  }
  return { action, pending, error }
}

function FormError({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-destructive">
      {message}
    </p>
  ) : null
}

export function CancelForm({ eventId, maxCharge }: { eventId: string; maxCharge: string }) {
  const { action, pending, error } = useSubmit((fd) => cancelEventAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form action={action} className="mt-6 grid max-w-md gap-2 border-t border-border pt-4">
      <h2 className="text-sm font-semibold">Cancelar evento</h2>
      <label className="grid gap-1">
        <span>Motivo de cancelación</span>
        <input name="reason" required minLength={3} className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Cargo por cancelación (opcional)</span>
        <input
          name="cancellationCharge"
          inputMode="decimal"
          placeholder="0.00"
          aria-describedby="cargo-ayuda"
          className={fieldClass}
        />
      </label>
      <p id="cargo-ayuda" className="text-sm text-muted-foreground">
        Máximo {formatMoney(BigInt(maxCharge))}. Vacío = sin cargo.
      </p>
      <FormError message={error} />
      <button type="submit" className={dangerButton} disabled={pending}>
        {pending ? 'Cancelando…' : 'Cancelar evento'}
      </button>
    </form>
  )
}
