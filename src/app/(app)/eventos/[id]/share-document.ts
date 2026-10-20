'use client'

import { waLink } from '@/modules/documents/domain/share'

/**
 * Decisión 6 de V4: hoja nativa del teléfono con el PDF adjunto. Sin soporte de archivos: descarga
 * el PDF y abre wa.me con el mensaje (si hay teléfono). Cancelar la hoja no es un error.
 */
export async function shareDocument(p: {
  url: string
  filename: string
  text: string
  phone: string | null
}): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const res = await fetch(p.url, { credentials: 'same-origin' })
  if (!res.ok) throw new Error('No se pudo obtener el PDF')
  const blob = await res.blob()
  const file = new File([blob], p.filename, { type: 'application/pdf' })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: p.text, title: p.filename })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      throw error
    }
  }
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = p.filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
  if (p.phone) window.open(waLink(p.phone, p.text), '_blank', 'noopener')
  return 'downloaded'
}
