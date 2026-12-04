'use client'

import { Menu, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { cn } from 'cn'
import { contenedor } from './estilo'

type Ancla = { href: string; etiqueta: string }

/** Diseño §1.1 y §2.1 (1): logo, anclas y acceso del equipo. Cliente solo por el menú del teléfono. */
export function Cabecera({
  nombre,
  logoSrc,
  anclas,
  conSesion,
  mostrarAcceso = true,
}: {
  nombre: string
  logoSrc: string | null
  anclas: Ancla[]
  conSesion: boolean
  /** La vitrina no tiene equipo que entre: no se pinta el enlace a /login. */
  mostrarAcceso?: boolean
}) {
  const [abierto, setAbierto] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  // Solo se mira si la cookie existe; la página es la misma para todos (diseño §1.1).
  const acceso = conSesion
    ? { href: '/inicio', etiqueta: 'Ir a mi panel' }
    : { href: '/login', etiqueta: 'Acceso del equipo' }

  return (
    <header
      className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && abierto) {
          setAbierto(false)
          boton.current?.focus()
        }
      }}
    >
      <div className={cn(contenedor, 'flex min-h-16 items-center justify-between gap-3')}>
        <a
          href="#inicio"
          className="flex min-h-11 min-w-0 items-center gap-3 rounded-control font-semibold"
        >
          {logoSrc ? (
            // eslint-disable-next-line @next/next/no-img-element -- el logo llega como data URL desde FILES_DIR
            <img src={logoSrc} alt="" className="size-10 shrink-0 rounded-tile object-contain" />
          ) : null}
          <span className="truncate text-base md:text-lg">{nombre}</span>
        </a>

        <nav aria-label="Secciones" className="hidden items-center gap-1 md:flex">
          {anclas.map((a) => (
            <a
              key={a.href}
              href={a.href}
              className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {a.etiqueta}
            </a>
          ))}
          {mostrarAcceso ? (
            <a
              href={acceso.href}
              className="ml-2 inline-flex min-h-11 items-center rounded-full border-[1.5px] border-border-control px-4 text-sm font-semibold transition-colors hover:bg-muted"
            >
              {acceso.etiqueta}
            </a>
          ) : null}
        </nav>

        <button
          ref={boton}
          type="button"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-muted md:hidden"
          aria-expanded={abierto}
          aria-controls="menu-movil"
          aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
          onClick={() => setAbierto((v) => !v)}
        >
          {abierto ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
        </button>
      </div>

      <nav
        id="menu-movil"
        aria-label="Secciones"
        hidden={!abierto}
        className="border-t border-border md:hidden"
      >
        <ul className={cn(contenedor, 'grid py-2')}>
          {anclas.map((a) => (
            <li key={a.href}>
              <a
                href={a.href}
                onClick={() => setAbierto(false)}
                className="flex min-h-11 items-center rounded-control px-2 text-base font-medium hover:bg-muted"
              >
                {a.etiqueta}
              </a>
            </li>
          ))}
          {mostrarAcceso ? (
            <li className="mt-1 border-t border-border pt-2">
              <a
                href={acceso.href}
                className="flex min-h-11 items-center rounded-control px-2 text-base font-semibold hover:bg-muted"
              >
                {acceso.etiqueta}
              </a>
            </li>
          ) : null}
        </ul>
      </nav>
    </header>
  )
}
