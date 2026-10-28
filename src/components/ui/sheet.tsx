'use client'

import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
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
  close = 'label',
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  footer?: ReactNode
  initialFocus?: RefObject<HTMLElement | null>
  /** `icon`: X roja. El nombre accesible sigue siendo Cerrar. */
  close?: 'label' | 'icon'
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
            'fixed inset-x-0 z-50 flex flex-col overflow-hidden border-t border-border-control bg-card p-4',
            'bottom-[var(--bottom-nav-h,3.5rem)] max-h-[calc(100dvh-var(--bottom-nav-h,3.5rem)-0.5rem)]',
            'md:bottom-0 md:max-h-[min(85dvh,40rem)] md:pb-[max(1rem,env(safe-area-inset-bottom))]',
            'lg:inset-y-0 lg:right-0 lg:bottom-auto lg:left-auto lg:w-[28rem] lg:max-h-none lg:border-t-0 lg:border-l',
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
            {close === 'icon' ? (
              <Dialog.Close
                aria-label="Cerrar"
                className="grid size-11 shrink-0 place-items-center rounded-control text-[var(--danger)]"
              >
                <X className="size-5" aria-hidden="true" />
              </Dialog.Close>
            ) : (
              <Dialog.Close className={buttonVariants({ variant: 'outline' })}>Cerrar</Dialog.Close>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-auto overscroll-contain">{children}</div>
          {footer ? <div className="mt-4 flex shrink-0 flex-wrap gap-2">{footer}</div> : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
