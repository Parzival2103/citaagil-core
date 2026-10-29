'use client'

import { useEffect } from 'react'

type StyleHost = { style: { overflow: string; overscrollBehavior: string } }

/**
 * Fija el documento mientras la app autenticada está montada: el único scroll
 * es el de `main#contenido`. Guarda los valores previos y devuelve cómo restaurarlos.
 */
export function lockScroll(el: StyleHost): () => void {
  const prevOverflow = el.style.overflow
  const prevOverscroll = el.style.overscrollBehavior
  el.style.overflow = 'hidden'
  el.style.overscrollBehavior = 'none'
  return () => {
    el.style.overflow = prevOverflow
    el.style.overscrollBehavior = prevOverscroll
  }
}

export function LockDocumentScroll() {
  useEffect(() => lockScroll(document.documentElement), [])
  return null
}
