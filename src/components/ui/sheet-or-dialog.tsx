'use client'

import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { cn } from 'cn'
import { floatingPanelClass } from '@/components/ui/floating-dialog'
import { Sheet } from '@/components/ui/sheet'

/**
 * Superficie flotante para un formulario. Hasta 1023 px es la hoja de siempre (`Sheet`): sube
 * desde abajo, sobre la barra inferior. Desde 1024 px es una ventana centrada de `max-w-lg`, con
 * el mismo velo y el mismo bloqueo del scroll de `#contenido`. Cerrado no pinta nada: el HTML del
 * servidor y el del cliente coinciden. Capas: velo z-40, ventana z-50; los avisos (z-[60]) van
 * por encima. Solo tokens (D-25).
 */
export function SheetOrDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
}) {
  const [narrow, setNarrow] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)')
    const apply = () => setNarrow(query.matches)
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [])

  // `Sheet` bloquea el scroll por su cuenta; la ventana centrada lo hace aquí.
  useEffect(() => {
    const main = document.getElementById('contenido')
    if (!open || narrow || !main) return
    main.setAttribute('data-scroll-locked', '')
    return () => {
      main.removeAttribute('data-scroll-locked')
    }
  }, [open, narrow])

  if (!open) return null

  if (narrow) {
    return (
      <Sheet
        open
        title={title}
        {...(description ? { description } : {})}
        onOpenChange={onOpenChange}
      >
        {children}
      </Sheet>
    )
  }

  return (
    <Dialog.Root open onOpenChange={onOpenChange} modal>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-foreground/30" />
        <Dialog.Popup
          aria-modal="true"
          className={cn(
            'fixed inset-0 z-50 m-auto flex h-fit max-h-[min(85dvh,40rem)] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden',
            floatingPanelClass,
          )}
        >
          <div className="mb-3 flex shrink-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <Dialog.Title tabIndex={-1} className="text-lg font-semibold outline-none">
                {title}
              </Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                  {description}
                </Dialog.Description>
              ) : null}
            </div>
            <Dialog.Close
              aria-label="Cerrar"
              className="grid size-11 shrink-0 place-items-center border-0 bg-transparent p-0 text-[var(--danger)]"
            >
              <X className="size-5" strokeWidth={2.5} aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-auto overscroll-contain">{children}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
