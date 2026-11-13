'use client'

import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useRef, type FormEvent, type ReactNode, type RefObject } from 'react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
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
