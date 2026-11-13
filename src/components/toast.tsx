'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { submitFailedResult } from '@/app/(app)/submit-failure'
import { NoticeView } from '@/components/ui/floating-dialog'
import type { Result } from '@/lib/result'

/** Un aviso dura 4 s en total o hasta que llega el siguiente (Hallazgos 15, 18 y 23). */
export const TOAST_MS = 4000
/** Los últimos 700 ms de esos 4 s son el desvanecido. */
export const TOAST_FADE_MS = 700

export type Toast = { id: number; message: string; leaving: boolean }

/**
 * Lógica del aviso sin React: un solo aviso a la vez; el siguiente sustituye al anterior y
 * reinicia sus dos fases (en pantalla y desvanecido). `dispose` limpia los temporizadores al
 * desmontar el proveedor.
 */
export function createToastController(onChange: (toast: Toast | null) => void) {
  let fadeTimer: ReturnType<typeof setTimeout> | null = null
  let removeTimer: ReturnType<typeof setTimeout> | null = null
  let seq = 0
  const clear = () => {
    if (fadeTimer !== null) clearTimeout(fadeTimer)
    if (removeTimer !== null) clearTimeout(removeTimer)
    fadeTimer = null
    removeTimer = null
  }
  return {
    show(message: string) {
      clear()
      seq += 1
      const id = seq
      onChange({ id, message, leaving: false })
      fadeTimer = setTimeout(() => {
        fadeTimer = null
        onChange({ id, message, leaving: true })
      }, TOAST_MS - TOAST_FADE_MS)
      removeTimer = setTimeout(() => {
        removeTimer = null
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

/** Pinta el aviso en el contenedor central (`NoticeView`): región viva fija, tenue y sin bloquear. */
export function ToastView({ toast }: { toast: Toast | null }) {
  return <NoticeView notice={toast} />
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
