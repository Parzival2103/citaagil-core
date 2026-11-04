import { useRef, useState, useTransition, type FormEvent } from 'react'
import type { Result, ResultError } from '@/lib/result'
import { submitFailureMessage } from './submit-failure'

/**
 * Envía un formulario a una Server Action y muestra su error, sin `<form action>`: así React no
 * vacía los campos cuando el servidor responde con error (C-9). Con `idempotent`, añade la clave
 * de §5.5: se crea en el primer envío del formulario abierto, se conserva ante un error o un
 * fallo de red (el reintento no duplica el efecto, C-8) y se renueva solo tras un éxito. No se
 * genera al renderizar, para que el HTML del servidor y el del cliente coincidan.
 */
export function useSubmit<T>(
  run: (fd: FormData) => Promise<Result<T>>,
  opts: {
    idempotent?: boolean
    onSuccess?: () => void
    /** Devuelve `true` si ya mostró el error por su cuenta: el formulario no lo repite. */
    onError?: (error: ResultError) => boolean | void
  } = {},
) {
  const keyRef = useRef<string | null>(null)
  const inFlight = useRef(false)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    const form = event.currentTarget
    const fd = new FormData(form)
    if (opts.idempotent) {
      keyRef.current ??= crypto.randomUUID()
      fd.set('idempotencyKey', keyRef.current)
    }
    setError(null)
    startTransition(async () => {
      try {
        const result = await run(fd)
        if (result.ok) {
          keyRef.current = null
          form.reset()
          opts.onSuccess?.()
        } else {
          setError(opts.onError?.(result.error) === true ? null : result.error.message)
        }
      } catch {
        setError(await submitFailureMessage())
      } finally {
        inFlight.current = false
      }
    })
  }
  const clearError = () => setError(null)
  return { onSubmit, pending, error, clearError }
}
