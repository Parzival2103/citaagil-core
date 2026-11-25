'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from 'cn'
import type { FotoGuardada } from '@/modules/landing/schemas'
import { Foto } from './foto'
import { VELO_MOVIL, VELO_SM } from './velo'

const AVANCE_MS = 8_000

const control =
  'inline-flex size-11 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/80 focus-visible:outline-white'

/**
 * Diseño §2.1 (2) y §4: fotos con `scroll-snap`, velo oscuro en degradado y el texto encima.
 * Avanza cada 8 s solo sin `prefers-reduced-motion`, y se detiene con el puntero o el foco dentro.
 */
export function HeroCarrusel({ fotos, children }: { fotos: FotoGuardada[]; children: ReactNode }) {
  const pista = useRef<HTMLUListElement>(null)
  const [actual, setActual] = useState(0)
  const [conPuntero, setConPuntero] = useState(false)
  const [conFoco, setConFoco] = useState(false)
  const [reducido, setReducido] = useState(true)
  const varias = fotos.length > 1

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const leer = () => setReducido(mq.matches)
    leer()
    mq.addEventListener('change', leer)
    return () => mq.removeEventListener('change', leer)
  }, [])

  const ir = useCallback(
    (i: number) => {
      const el = pista.current
      if (!el) return
      const destino = (i + fotos.length) % fotos.length
      el.scrollTo({ left: destino * el.clientWidth, behavior: reducido ? 'auto' : 'smooth' })
    },
    [fotos.length, reducido],
  )

  useEffect(() => {
    if (!varias || reducido || conPuntero || conFoco) return
    const t = window.setInterval(() => ir(actual + 1), AVANCE_MS)
    return () => window.clearInterval(t)
  }, [varias, reducido, conPuntero, conFoco, actual, ir])

  return (
    <section
      id="inicio"
      aria-labelledby="hero-titulo"
      className="relative isolate flex min-h-[36rem] scroll-mt-20 items-end overflow-hidden bg-black md:min-h-[42rem]"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setConPuntero(true)}
      onPointerLeave={() => setConPuntero(false)}
      onFocus={() => setConFoco(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setConFoco(false)
      }}
    >
      <div
        role="region"
        aria-roledescription="carrusel"
        aria-label="Fotos del salón"
        className="absolute inset-0 -z-10"
      >
        <ul
          ref={pista}
          // Fuera del orden de Tab: los botones anterior y siguiente ya mueven la pista, y el foco del
          // navegador sobre un contenedor desplazable quedaba recortado e invisible sobre el velo.
          tabIndex={-1}
          className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => {
            const el = e.currentTarget
            if (el.clientWidth > 0) setActual(Math.round(el.scrollLeft / el.clientWidth))
          }}
        >
          {fotos.map((f, i) => (
            <li
              key={`${f.id}-${i}`}
              role="group"
              aria-roledescription="diapositiva"
              aria-label={`${i + 1} de ${fotos.length}`}
              className="relative h-full w-full shrink-0 snap-start"
            >
              <Foto
                foto={f}
                sizes="100vw"
                prioridad={i === 0}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </li>
          ))}
        </ul>
        {/* Velo (H-0028): criterio 4.5:1 del texto blanco sobre la foto más clara (D-25, CA-26), ver
            `velo.ts`. Móvil: degradado vertical de ancho completo. Desde sm: abajo a la izquierda. */}
        <div aria-hidden className={VELO_MOVIL} />
        <div aria-hidden className={VELO_SM} />
      </div>

      {/* El texto deja pasar el deslizamiento a la pista; sus botones sí reciben el toque. */}
      <div className="pointer-events-none w-full">{children}</div>

      {varias ? (
        <div className="absolute right-4 bottom-16 z-10 flex items-center gap-2 max-sm:hidden md:right-8 md:bottom-24">
          <button
            type="button"
            className={control}
            aria-label="Foto anterior"
            onClick={() => ir(actual - 1)}
          >
            <ChevronLeft aria-hidden className="size-6" />
          </button>
          <p className="min-w-12 rounded-full bg-black/60 px-3 py-1 text-center text-sm font-medium text-white tabular-nums">
            <span className="sr-only">Foto </span>
            {actual + 1}
            <span aria-hidden> / </span>
            <span className="sr-only"> de </span>
            {fotos.length}
          </p>
          <button
            type="button"
            className={control}
            aria-label="Foto siguiente"
            onClick={() => ir(actual + 1)}
          >
            <ChevronRight aria-hidden className="size-6" />
          </button>
        </div>
      ) : null}

      {varias ? (
        // Solo en móvil (< sm): un punto por foto y la actual como pastilla. Centrados, para no
        // chocar con el botón flotante de WhatsApp (a la derecha). Cada botón mide 44 px aunque
        // lo que se ve sea pequeño; el anillo oscuro mantiene el contraste sobre el velo.
        <div className="absolute inset-x-0 bottom-16 z-10 flex flex-wrap items-center justify-center px-4 sm:hidden">
          {fotos.map((f, i) => (
            <button
              key={`${f.id}-${i}`}
              type="button"
              className="inline-flex h-11 min-w-11 items-center justify-center rounded-full focus-visible:outline-white"
              aria-label={`Foto ${i + 1} de ${fotos.length}`}
              aria-current={i === actual ? 'true' : undefined}
              onClick={() => ir(i)}
            >
              <span
                aria-hidden
                className={cn(
                  'block h-2 rounded-full ring-1 ring-black/40 transition-[width,background-color] duration-(--motion-fast) motion-reduce:transition-none',
                  i === actual ? 'w-6 bg-white' : 'w-2 bg-white/60',
                )}
              />
            </button>
          ))}
        </div>
      ) : null}
    </section>
  )
}
