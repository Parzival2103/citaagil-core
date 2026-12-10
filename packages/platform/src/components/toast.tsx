'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { NoticeView } from './ui/floating-dialog'

/** Un aviso dura 4 s en total o hasta que llega el siguiente. */
export const TOAST_MS = 4000
/** Los últimos 700 ms de esos 4 s son el desvanecido. */
export const TOAST_FADE_MS = 700

export type Toast = { id: number; message: string; leaving: boolean }

/**
 * Lógica del aviso sin React: un solo aviso a la vez; el siguiente sustituye al anterior y
 * reinicia sus dos fases. `dispose` limpia los temporizadores al desmontar el proveedor.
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

/** Pinta el aviso en el contenedor central (`NoticeView`). */
export function ToastView({ toast }: { toast: Toast | null }) {
  return <NoticeView notice={toast} />
}
