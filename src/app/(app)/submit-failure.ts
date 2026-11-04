import { unstable_rethrow } from 'next/navigation'
import { fail, type Result } from '@/lib/result'

export const MAINTENANCE_MESSAGE = 'Estamos actualizando Cita Ágil. Inténtalo en unos minutos.'
export const CONNECTION_MESSAGE = 'No se pudo completar. Revisa tu conexión e inténtalo de nuevo.'

/** Tras un envío fallido: si la instalación está en la ventana de actualización, lo dice. */
export async function submitFailureMessage(fetchImpl: typeof fetch = fetch): Promise<string> {
  try {
    const res = await fetchImpl('/api/health', { cache: 'no-store' })
    const body = (await res.json()) as { maintenance?: boolean }
    return body.maintenance === true ? MAINTENANCE_MESSAGE : CONNECTION_MESSAGE
  } catch {
    return CONNECTION_MESSAGE
  }
}

/**
 * Un envío que no llegó a responder (el 503 de la ventana o la red) pasa a ser un error del
 * formulario. Así no cae en `error.tsx` y no se pierde lo escrito. Los errores del router
 * (`redirect()` o `notFound()` de una acción) se relanzan: son navegación, no fallas.
 */
export async function submitFailedResult(
  error: unknown,
  message: () => Promise<string> = () => submitFailureMessage(),
): Promise<Result<never>> {
  unstable_rethrow(error)
  return fail({ code: 'SUBMIT_FAILED', message: await message() })
}

/** Envuelve una acción de `useActionState` que no pasa por `withToast`. */
export function withSubmitFailure<Prev, Payload, R extends { ok: boolean }>(
  action: (prev: Prev, payload: Payload) => Promise<R>,
  message?: () => Promise<string>,
): (prev: Prev, payload: Payload) => Promise<R | Result<never>> {
  return async (prev, payload) => {
    try {
      return await action(prev, payload)
    } catch (e) {
      return submitFailedResult(e, message)
    }
  }
}
