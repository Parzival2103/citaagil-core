'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { submitFailedResult } from '@/app/(app)/submit-failure'
import type { Result } from '@/lib/result'

/** Un aviso dura 4 s o hasta que llega el siguiente (Hallazgos 15, 18 y 23). */
export const TOAST_MS = 4000

export type Toast = { id: number; message: string }

/**
 * Lógica del aviso sin React: un solo aviso a la vez; el siguiente sustituye al anterior y
 * reinicia su plazo. `dispose` limpia el temporizador al desmontar el proveedor.
 */
export function createToastController(onChange: (toast: Toast | null) => void) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let seq = 0
  const clear = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  return {
    show(message: string) {
      clear()
      seq += 1
      onChange({ id: seq, message })
      timer = setTimeout(() => {
        timer = null
        onChange(null)
      }, TOAST_MS)
    },
    dispose: clear,
  }
}

// Fuera del proveedor (render de prueba, página fuera de la app) el aviso no hace nada.
const ToastContext = createContext<(message: string) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const [controller] = useState(() => createToastController(setToast))
  useEffect(() => controller.dispose, [controller])
  return (
    <ToastContext value={controller.show}>
      {children}
      <ToastView toast={toast} />
    </ToastContext>
  )
}

export function useToast(): (message: string) => void {
  return useContext(ToastContext)
}

/** Región viva fija al centro; la pastilla cambia de `key` para que el mismo texto se anuncie otra vez. */
export function ToastView({ toast }: { toast: Toast | null }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-1/3 z-50 flex justify-center px-4"
    >
      {toast ? (
        <p
          key={toast.id}
          className="pointer-events-auto max-w-sm rounded-tile bg-card px-4 py-3 text-foreground shadow ring-1 ring-foreground/10"
        >
          {toast.message}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Envuelve una acción de `useActionState`: cuando el resultado sale bien, avisa una sola vez con
 * `message` (o con lo que devuelva la función; `null` = sin aviso). El aviso sale al resolver la
 * acción, no en un efecto: no se repite al volver a pintar ni se pierde si el formulario se desmonta.
 * Si el envío no llega a responder (ventana de actualización o red), devuelve el error al formulario
 * en lugar de lanzar (`submitFailedResult`).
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
