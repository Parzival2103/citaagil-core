'use client'

import { Popover } from '@base-ui/react/popover'
import { X } from 'lucide-react'
import { cloneElement, useEffect, useState, type ReactElement, type ReactNode } from 'react'
import { cn } from 'cn'
import { Sheet } from '@/components/ui/sheet'

/**
 * Debajo de 1024 px el contenido es una hoja desde abajo (`Sheet`); en `lg` es una ventana
 * flotante anclada al botón que nunca se sale de la pantalla: se voltea o se desplaza al
 * chocar con el borde y, si no cabe, hace scroll por dentro (alto = `--available-height`).
 * El foco entra al abrir y vuelve al botón al cerrar. Con `locked` (p. ej. mientras se
 * envía) no se cierra con Esc, clic fuera ni la X.
 */
export function PopoverOrSheet({
  open,
  onOpenChange,
  title,
  trigger,
  locked = false,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** El botón que abre; en pantallas anchas es también el ancla de la ventana. */
  trigger: ReactElement<{
    onClick?: () => void
    'aria-expanded'?: boolean
    'aria-haspopup'?: 'dialog'
  }>
  locked?: boolean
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

  const change = (next: boolean) => {
    if (!next && locked) return
    onOpenChange(next)
  }

  if (narrow) {
    return (
      <>
        {cloneElement(trigger, {
          onClick: () => onOpenChange(true),
          'aria-expanded': open,
          'aria-haspopup': 'dialog',
        })}
        {open ? (
          <Sheet open title={title} onOpenChange={change}>
            {children}
          </Sheet>
        ) : null}
      </>
    )
  }

  return (
    <Popover.Root open={open} onOpenChange={change} modal>
      <Popover.Trigger render={trigger} />
      <Popover.Portal>
        <Popover.Positioner
          side="top"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          collisionAvoidance={{ side: 'flip', align: 'shift', fallbackAxisSide: 'end' }}
          className="z-50"
        >
          <Popover.Popup
            className={cn(
              'flex w-[28rem] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-card border border-border-control bg-card p-4 text-foreground shadow-lg',
              'max-h-[var(--available-height)]',
            )}
          >
            <div className="mb-3 flex shrink-0 items-start justify-between gap-3">
              <Popover.Title className="min-w-0 text-lg font-semibold">{title}</Popover.Title>
              <Popover.Close
                aria-label="Cerrar"
                className="grid size-11 shrink-0 place-items-center border-0 bg-transparent p-0 text-[var(--danger)]"
              >
                <X className="size-5" strokeWidth={2.5} aria-hidden="true" />
              </Popover.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
