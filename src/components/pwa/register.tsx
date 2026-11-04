'use client'

import { useEffect } from 'react'

/** Registra el service worker que permite instalar Cita Ágil en el teléfono. */
export function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .catch(() => {})
  }, [])
  return null
}
