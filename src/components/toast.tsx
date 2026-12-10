'use client'

import { submitFailedResult } from '@/app/(app)/submit-failure'
import type { Result } from '@/lib/result'

export {
  TOAST_MS,
  TOAST_FADE_MS,
  createToastController,
  ToastProvider,
  useToast,
  ToastView,
  type Toast,
} from '@citaagil/platform/toast'

/**
 * Envuelve una acción de `useActionState`: cuando el resultado sale bien, avisa una sola vez con
 * `message` (o con lo que devuelva la función; `null` = sin aviso). Si el envío no llega a responder
 * (ventana de actualización o red), devuelve el error al formulario en lugar de lanzar.
 */
export function withToast<Prev, Payload, R extends { ok: boolean }>(
  action: (prev: Prev, payload: Payload) => Promise<R>,
  toast: (message: string) => void,
  message: string | ((result: R) => string | null),
): (prev: Prev, payload: Payload) => Promise<R | Result<never>> {
  return async (prev, payload) => {
    let result: R
    try {
      result = await action(prev, payload)
    } catch (e) {
      return submitFailedResult(e)
    }
    const text = typeof message === 'function' ? message(result) : result.ok ? message : null
    if (text) toast(text)
    return result
  }
}
