'use client'

import { X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

const MOTION_MS = 180

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Cierra el panel del calendario. En el teléfono espera la salida; el mes y el formulario no se tocan antes. */
export function closeCalendarPanel(closeHref: string, navigate: (href: string) => void) {
  const panel = document.querySelector<HTMLElement>('.motion-panel')
  if (!panel || prefersReducedMotion()) {
    navigate(closeHref)
    return
  }
  panel.setAttribute('data-leaving', '')
  window.setTimeout(() => navigate(closeHref), MOTION_MS)
}

export function PanelHeader({
  titleId,
  title,
  closeHref,
}: {
  titleId: string
  title: string
  closeHref: string
}) {
  const router = useRouter()

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)')
    const main = document.getElementById('contenido')
    if (!main || desktop.matches) return
    main.setAttribute('data-scroll-locked', '')
    return () => main.removeAttribute('data-scroll-locked')
  }, [])

  return (
    <div className="mb-3 flex items-center justify-between gap-3 border-b border-border pb-3">
      <h2 id={titleId} className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">
        {title}
      </h2>
      <button
        type="button"
        aria-label="Cerrar"
        className="grid size-11 shrink-0 place-items-center rounded-control text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        onClick={() => closeCalendarPanel(closeHref, (href) => router.push(href))}
      >
        <X aria-hidden="true" className="size-5" />
      </button>
    </div>
  )
}
