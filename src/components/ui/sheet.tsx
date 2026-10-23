'use client'

import { Dialog } from '@base-ui/react/dialog'
import { useEffect, type ReactNode, type RefObject } from 'react'
import { buttonVariants } from './button'
import { cn } from 'cn'

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  footer,
  initialFocus,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  footer?: ReactNode
  initialFocus?: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  useEffect(() => {
    const main = document.getElementById('contenido')
    if (!open || !main) return
    main.setAttribute('data-scroll-locked', '')
    return () => {
      main.removeAttribute('data-scroll-locked')
    }
  }, [open])

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange} modal>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-foreground/30" />
        <Dialog.Popup
          aria-modal="true"
          initialFocus={initialFocus}
          className={cn(
            'fixed inset-x-0 bottom-[var(--bottom-nav-h,3.5rem)] z-50 max-h-[min(85dvh,40rem)] overflow-auto overscroll-contain border-t border-border-control bg-card p-4',
            'md:bottom-0 md:pb-[max(1rem,env(safe-area-inset-bottom))]',
            'lg:inset-y-0 lg:right-0 lg:left-auto lg:w-[28rem] lg:max-h-none lg:border-t-0 lg:border-l',
          )}
        >
          <div className="mb-3 flex items-start justify-between gap-3">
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
            <Dialog.Close className={buttonVariants({ variant: 'outline' })}>Cerrar</Dialog.Close>
          </div>
          {children}
          {footer ? <div className="mt-4 flex flex-wrap gap-2">{footer}</div> : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
