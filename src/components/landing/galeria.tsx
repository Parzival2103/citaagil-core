'use client'

import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FotoGuardada } from '@/modules/landing/schemas'
import { banda, contenedor, Encabezado } from './estilo'
import { Foto } from './foto'

const control =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:outline-white'

/** Diseño §2.1 (8): cuadrícula; una foto se abre en un `<dialog>` con anterior, siguiente y Esc. */
export function Galeria({ fotos, alterna }: { fotos: FotoGuardada[]; alterna?: boolean }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const [indice, setIndice] = useState<number | null>(null)
  const actual = indice === null ? null : fotos[indice]
  const varias = fotos.length > 1

  useEffect(() => {
    const d = dialogo.current
    if (d && indice !== null && !d.open) d.showModal()
  }, [indice])

  const mover = (paso: number) =>
    setIndice((i) => (i === null ? i : (i + paso + fotos.length) % fotos.length))
  const cerrar = () => dialogo.current?.close()

  return (
    <section id="galeria" aria-labelledby="galeria-titulo" className={banda(alterna)}>
      <div className={contenedor}>
        <Encabezado id="galeria-titulo" titulo="Galería" />
        <ul className="mt-10 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3 lg:grid-cols-4">
          {fotos.map((f, i) => (
            <li key={`${f.id}-${i}`}>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Ampliar foto: ${f.alt}`}
                onClick={() => setIndice(i)}
                className="group block w-full overflow-hidden rounded-tile bg-muted"
              >
                <Foto
                  foto={f}
                  sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                  className="aspect-square w-full object-cover transition-transform duration-(--motion-reveal) group-hover:scale-105"
                />
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Esc lo cierra el propio `<dialog>`; al cerrar, el foco vuelve a la foto que lo abrió. */}
      <dialog
        ref={dialogo}
        aria-labelledby="galeria-ampliada"
        onClose={() => setIndice(null)}
        onKeyDown={(e) => {
          if (!varias) return
          if (e.key === 'ArrowLeft') mover(-1)
          if (e.key === 'ArrowRight') mover(1)
        }}
        className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-white backdrop:bg-black/95"
      >
        {actual ? (
          <div
            className="flex h-full flex-col gap-3 p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) cerrar()
            }}
          >
            <div className="-mx-4 -mt-4 flex items-center justify-between gap-3 bg-black px-4 py-3">
              <p id="galeria-ampliada" className="text-sm font-medium text-white/85 tabular-nums">
                Foto {indice! + 1} de {fotos.length}
              </p>
              <button type="button" className={control} aria-label="Cerrar" onClick={cerrar}>
                <X aria-hidden className="size-6" />
              </button>
            </div>
            <figure
              className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3"
              onClick={(e) => {
                if (e.target === e.currentTarget) cerrar()
              }}
            >
              <Foto
                key={actual.id}
                foto={actual}
                sizes="100vw"
                prioridad
                className="max-h-[calc(100dvh-10rem)] w-auto max-w-full rounded-tile object-contain"
              />
              <figcaption className="max-w-2xl text-center text-sm text-pretty text-white/85">
                {actual.alt}
              </figcaption>
            </figure>
            {varias ? (
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  className={control}
                  aria-label="Foto anterior"
                  onClick={() => mover(-1)}
                >
                  <ChevronLeft aria-hidden className="size-6" />
                </button>
                <button
                  type="button"
                  className={control}
                  aria-label="Foto siguiente"
                  onClick={() => mover(1)}
                >
                  <ChevronRight aria-hidden className="size-6" />
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </section>
  )
}
