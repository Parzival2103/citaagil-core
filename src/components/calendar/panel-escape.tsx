'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Escape cierra el panel del día. No se usa en captura ni bloqueo: cerrar perdería lo tecleado. */
export function PanelEscape({ closeHref }: { closeHref: string }) {
  const router = useRouter()
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="alertdialog"]')) return
      router.push(closeHref)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [closeHref, router])
  return null
}
