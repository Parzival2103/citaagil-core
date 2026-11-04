'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { buttonVariants } from '@/components/ui/button'

export type ProofKind = 'image' | 'pdf'

/** Escape es la única tecla que cierra el visor. */
export function isCloseKey(key: string): boolean {
  return key === 'Escape'
}

const FOCUSABLE = 'button:not([disabled]), iframe, a[href], [tabindex]:not([tabindex="-1"])'

/**
 * El comprobante dentro de un diálogo: el archivo lo sigue sirviendo `/api/payment-proofs/[id]`
 * (autenticado, sin caché). El foco entra al botón «Cerrar» al abrir. El contenido de la app
 * se desplaza dentro de `main`, así que no se bloquea el scroll de la página.
 */
export function ProofDialog({
  href,
  label,
  kind,
  onClose,
}: {
  href: string
  label: string
  kind: ProofKind
  onClose: () => void
}) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeButton.current?.focus()
  }, [])

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (isCloseKey(event.key)) {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  // El foco no sale del diálogo con Tab.
  function keepFocusInside(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab' || !panel.current) return
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE))
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) return
    const active = document.activeElement
    if (event.shiftKey && active === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={keepFocusInside}
        className="grid max-h-full w-full max-w-3xl gap-3 overflow-auto rounded-lg border border-border bg-background p-4"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">
            {label}
          </h2>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            className={`${buttonVariants({ variant: 'outline' })} shrink-0`}
          >
            Cerrar
          </button>
        </div>
        {kind === 'image' ? (
          // Ruta autenticada y sin caché: `next/image` no aplica.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={href} alt={label} className="max-h-[70dvh] w-full object-contain" />
        ) : (
          <>
            <iframe
              src={href}
              title={label}
              className="h-[70dvh] w-full rounded-md border border-border"
            />
            {/* Android Chrome no pinta un PDF en un iframe e iOS Safari solo la primera página:
                siempre debe quedar una salida para ver el archivo completo. */}
            <a
              href={href}
              download
              className={`${buttonVariants({ variant: 'outline' })} justify-self-start`}
            >
              Descargar el PDF
            </a>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * Botón que abre el comprobante en un diálogo de la app, en vez de otra pestaña.
 * `children` reemplaza el texto del botón (p. ej. la miniatura); `label` nombra el diálogo.
 */
export function ProofViewer({
  href,
  label,
  kind,
  className,
  children,
}: {
  href: string
  label: string
  kind: ProofKind
  className?: string
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => {
    setOpen(false)
    trigger.current?.focus()
  }, [])
  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={className}
      >
        {children ?? label}
      </button>
      {open
        ? // En `body`: un ancestro con transform o contención no recorta el `fixed`.
          createPortal(
            <ProofDialog href={href} label={label} kind={kind} onClose={close} />,
            document.body,
          )
        : null}
    </>
  )
}
