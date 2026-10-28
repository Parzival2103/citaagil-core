'use client'

import type { MouseEvent, ReactNode } from 'react'

const PULSE_MS = 2800

/** Desliza hasta la tarjeta y enciende su contorno. Con menos movimiento, llega directo y el contorno se queda quieto. */
export function ReportJump({
  href,
  className,
  children,
}: {
  href: string
  className: string
  children: ReactNode
}) {
  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    const target = document.getElementById(href.slice(1))
    if (!target) return
    event.preventDefault()
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    const url = new URL(window.location.href)
    url.hash = href
    window.history.replaceState(null, '', url)
    target.classList.remove('report-pulse')
    void target.offsetWidth
    target.classList.add('report-pulse')
    const previous = Number(target.dataset.pulseTimer)
    if (previous) window.clearTimeout(previous)
    target.dataset.pulseTimer = String(
      window.setTimeout(() => {
        target.classList.remove('report-pulse')
        delete target.dataset.pulseTimer
      }, PULSE_MS),
    )
  }

  return (
    <a href={href} onClick={onClick} className={className}>
      {children}
    </a>
  )
}
