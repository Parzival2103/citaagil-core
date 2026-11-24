'use client'

import { AlertDialog } from '@base-ui/react/alert-dialog'
import { X } from 'lucide-react'
import Link from 'next/link'
import { useRef, type FormEvent, type ReactNode, type RefObject } from 'react'
import { cn } from 'cn'
import { Button, buttonVariants } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-alert'

/**
 * Carcasa común de los avisos y las confirmaciones: un panel centrado sobre la pantalla, con el
 * fondo atenuado, por encima de las hojas (`Sheet` usa z-40 y z-50). Solo tokens (D-25).
 */
export const floatingLayerClass = 'fixed inset-0 z-[60]'
export const floatingPanelClass =
  'rounded-tile border border-border-control bg-card p-4 text-foreground shadow-lg [overflow-wrap:anywhere]'

/** Fondo del aviso: más tenue que el de la confirmación (`bg-foreground/30`) y no bloquea clics. */
const noticeBackdropClass = 'bg-foreground/15'

export type Notice = { id: number; message: string; leaving: boolean }

/**
 * Modo aviso: se va solo, sin botones, no bloquea (`pointer-events-none`). La región viva queda
 * siempre en el árbol para que el lector de pantalla no pierda el anuncio; el panel cambia de `key`
 * para que el mismo texto se anuncie otra vez. Con «reducir movimiento» desaparece sin animación.
 */
export function NoticeView({ notice }: { notice: Notice | null }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(floatingLayerClass, 'pointer-events-none grid place-items-center px-4')}
    >
      {notice ? <FloatingDialog key={notice.id} notice={notice} /> : null}
    </div>
  )
}

/** Fondo atenuado + panel centrado del aviso. */
function FloatingDialog({ notice }: { notice: Notice }) {
  const motion = notice.leaving ? 'motion-dialog-out' : 'motion-dialog-in'
  return (
    <>
      <div aria-hidden="true" className={cn('absolute inset-0', noticeBackdropClass, motion)} />
      <p className={cn(floatingPanelClass, 'relative max-w-sm', motion)}>{notice.message}</p>
    </>
  )
}

export type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** El resumen que ya existe en cada sitio. */
  description?: string | undefined
  confirmLabel: string
  pendingLabel?: string | undefined
  cancelLabel?: string | undefined
  /** Botón de confirmar en rojo; el foco inicial es siempre el de cancelar. */
  destructive?: boolean | undefined
  /** Mientras envía no se puede cerrar (Esc, fondo ni «cancelar»). */
  pending?: boolean | undefined
  /** Error del servidor: se muestra dentro y el diálogo no se cierra. */
  error?: string | null | undefined
  /** Sin `children`: se llama al pulsar el botón. */
  onConfirm?: () => void
  /** Con `children` (campos): el contenido va en un `<form>` y el botón es `submit`. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void
  children?: ReactNode
}

/**
 * Modo confirmación: «¿seguro?» modal sobre `AlertDialog`. Centrada, con el fondo atenuado,
 * `role="alertdialog"`, foco inicial en cancelar (que vuelve al botón de origen al cerrar), Esc y
 * toque en el fondo cancelan. Quien llama pone `open=false` al tener éxito.
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { open, onOpenChange, pending = false } = props
  const cancelRef = useRef<HTMLButtonElement>(null)
  const cancel = () => {
    if (!pending) onOpenChange(false)
  }
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && pending) return
        onOpenChange(next)
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop
          // Dentro de una hoja (salón, usuario, paquete) la confirmación es anidada y Base UI no
          // pinta su fondo si no se fuerza: sin él no habría atenuado ni toque en el fondo.
          forceRender
          onClick={cancel}
          className={cn(floatingLayerClass, 'bg-foreground/30 motion-dialog-in')}
        />
        <AlertDialog.Popup
          initialFocus={cancelRef}
          // Los clics del diálogo no deben subir por el árbol de React hasta el sitio que lo abrió.
          onClick={(event) => event.stopPropagation()}
          className={cn(
            floatingLayerClass,
            floatingPanelClass,
            'm-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto motion-dialog-in',
          )}
        >
          <ConfirmDialogBody {...props} cancelRef={cancelRef} />
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}

/** Contenido del diálogo (título, resumen, campos, error y botones). Aparte para poder probarlo sin portal. */
export function ConfirmDialogBody({
  onOpenChange,
  title,
  description,
  confirmLabel,
  pendingLabel,
  cancelLabel = 'No, conservar',
  destructive = false,
  pending = false,
  error = null,
  onConfirm,
  onSubmit,
  children,
  cancelRef,
}: ConfirmDialogProps & { cancelRef?: RefObject<HTMLButtonElement | null> }) {
  const withForm = Boolean(onSubmit)
  const content = (
    <div className="grid gap-3">
      <AlertDialog.Title className="text-lg font-semibold [overflow-wrap:anywhere]">
        {title}
      </AlertDialog.Title>
      {description ? (
        <AlertDialog.Description className="text-sm [overflow-wrap:anywhere]">
          {description}
        </AlertDialog.Description>
      ) : null}
      {children}
      <FormError message={error} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          ref={cancelRef}
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => onOpenChange(false)}
        >
          {cancelLabel}
        </Button>
        <Button
          type={withForm ? 'submit' : 'button'}
          variant={destructive ? 'destructive' : 'default'}
          loading={pending}
          onClick={withForm ? undefined : onConfirm}
        >
          {pending ? (pendingLabel ?? confirmLabel) : confirmLabel}
        </Button>
      </div>
    </div>
  )
  if (!withForm) return content
  return (
    <form
      onSubmit={(event) => {
        // El envío no debe subir por el árbol de React hasta un formulario que contenga al disparador.
        event.stopPropagation()
        onSubmit?.(event)
      }}
    >
      {content}
    </form>
  )
}

export type ContinueDialogProps = {
  open: boolean
  /** Cruz, Esc y toque en el fondo. Quien llama decide a dónde vuelve. */
  onClose: () => void
  title: string
  /** El resumen de una línea. */
  description?: string | undefined
  continueLabel: string
  /** Enlace interno al que lleva el botón de continuar. */
  continueHref: string
}

/**
 * Modo continuar: «salió bien, ¿qué sigue?». Modal sobre `AlertDialog`, centrado y con el fondo
 * atenuado como la confirmación, pero con una cruz «Cerrar» y un solo enlace para continuar; no
 * pregunta «¿seguro?». Foco inicial en el enlace de continuar. La cruz, Esc y el toque en el fondo
 * llaman a `onClose`. Se abre con la respuesta del servidor, nunca antes (D-25).
 */
export function ContinueDialog(props: ContinueDialogProps) {
  const { open, onClose } = props
  const continueRef = useRef<HTMLAnchorElement>(null)
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop
          // Vive sobre una hoja del calendario (anidado): sin `forceRender` Base UI no pinta el fondo.
          forceRender
          onClick={onClose}
          className={cn(floatingLayerClass, 'bg-foreground/30 motion-dialog-in')}
        />
        <AlertDialog.Popup
          initialFocus={continueRef}
          // Los clics del diálogo no deben subir por el árbol de React hasta la hoja que lo abrió.
          onClick={(event) => event.stopPropagation()}
          className={cn(
            floatingLayerClass,
            floatingPanelClass,
            'm-auto h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto motion-dialog-in',
          )}
        >
          <ContinueDialogBody {...props} continueRef={continueRef} />
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}

/** Contenido del diálogo de continuar. Aparte para poder probarlo sin portal. */
export function ContinueDialogBody({
  onClose,
  title,
  description,
  continueLabel,
  continueHref,
  continueRef,
}: ContinueDialogProps & { continueRef?: RefObject<HTMLAnchorElement | null> }) {
  return (
    <div className="grid gap-3">
      <div className="flex items-start justify-between gap-3">
        <AlertDialog.Title className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">
          {title}
        </AlertDialog.Title>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Cerrar"
          className="-mr-2 -mt-2 shrink-0"
          onClick={() => onClose()}
        >
          <X aria-hidden="true" className="size-5" />
        </Button>
      </div>
      {description ? (
        <AlertDialog.Description className="text-sm [overflow-wrap:anywhere]">
          {description}
        </AlertDialog.Description>
      ) : null}
      <div className="flex justify-end">
        <Link ref={continueRef} href={continueHref} className={buttonVariants()}>
          {continueLabel}
        </Link>
      </div>
    </div>
  )
}
