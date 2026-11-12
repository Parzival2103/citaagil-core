import { cn } from 'cn'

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
