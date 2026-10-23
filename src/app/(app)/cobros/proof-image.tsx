'use client'

import { useEffect, useRef, useState } from 'react'
import { Callout } from '@/components/ui/callout'

const OPEN_LINK = 'inline-flex min-h-11 items-center font-semibold text-primary-on-page'

/**
 * El comprobante en imagen. Si no carga (archivo faltante, red caída), lo dice con palabras y deja
 * el enlace para abrirlo aparte. Revisa también `complete` al montar: una imagen que falla antes de
 * hidratar no dispara `onError` en React.
 */
export function ProofImage({ href, alt }: { href: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const el = img.current
    if (el && el.complete && el.naturalWidth === 0) setFailed(true)
  }, [])
  return (
    <div className="grid gap-1">
      {failed ? (
        <Callout tone="warning">
          No se pudo cargar el comprobante. Ábrelo en otra pestaña o vuelve a intentarlo.
        </Callout>
      ) : (
        <a href={href} target="_blank" rel="noopener noreferrer" className="block">
          {/* Ruta autenticada y sin caché: `next/image` no aplica. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={img}
            src={href}
            alt={alt}
            onError={() => setFailed(true)}
            className="max-h-[70vh] w-full rounded-md border border-border bg-muted object-contain"
          />
        </a>
      )}
      <a href={href} target="_blank" rel="noopener noreferrer" className={OPEN_LINK}>
        Abrir la imagen completa
      </a>
    </div>
  )
}
