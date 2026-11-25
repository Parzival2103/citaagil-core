'use client'

import { useEffect, useState } from 'react'
import { cn } from 'cn'
import { ID_COTIZACION } from './cotizacion-fecha'
import { externo, WhatsAppIcono } from './estilo'

/**
 * Diseño §2.1: en el teléfono, botón flotante de WhatsApp. Se aparta mientras la consulta, «Arma tu
 * cotización» (que trae su propia barra y botón de WhatsApp) o el pie están a la vista, para no taparlos.
 * Desde `md` no se pinta. Un id que no existe en la página se ignora.
 */
export function WhatsappFlotante({ href }: { href: string }) {
  const [oculto, setOculto] = useState(false)

  useEffect(() => {
    const vigilados = ['consulta', ID_COTIZACION, 'pie']
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)
    if (vigilados.length === 0 || typeof IntersectionObserver === 'undefined') return
    const visibles = new Set<Element>()
    const io = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (e.isIntersecting) visibles.add(e.target)
        else visibles.delete(e.target)
      }
      setOculto(visibles.size > 0)
    })
    vigilados.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  return (
    <a
      href={href}
      {...externo}
      aria-label="Escribir por WhatsApp"
      aria-hidden={oculto || undefined}
      tabIndex={oculto ? -1 : undefined}
      className={cn(
        'fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg ring-1 ring-foreground/10 transition-[opacity,translate] duration-(--motion-fast) md:hidden',
        oculto && 'pointer-events-none translate-y-4 opacity-0',
      )}
    >
      <WhatsAppIcono className="size-7" />
    </a>
  )
}
