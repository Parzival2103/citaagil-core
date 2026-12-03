import type { ReactNode } from 'react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { insetRowClass, listStackClass } from '@/components/ui/surface'
import { cn } from 'cn'
import { PanelEscape } from './panel-escape'
import { PanelHeader } from './panel-header'

/** Marco compartido por el panel del día, la captura rápida y el bloqueo: no modal, una sola instancia. */
export const panelFrame =
  'motion-panel fixed inset-x-0 bottom-[var(--bottom-nav-h)] z-30 max-h-[min(70dvh,40rem)] overflow-auto overscroll-contain border-t border-border-control bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:static lg:inset-auto lg:z-auto lg:max-h-[calc(100dvh-8rem)] lg:overflow-auto lg:border-t-0 lg:border-l lg:border-border lg:bg-transparent lg:p-0 lg:pb-0 lg:pl-5'

const rowLink = insetRowClass

function EventCard({ event }: { event: DaySheetEvent }) {
  const body = (
    <span className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block font-semibold [overflow-wrap:anywhere]">{event.title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{event.detail}</span>
      </span>
      {event.aside ? (
        <span className="max-w-[45%] shrink-0 text-right text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {event.aside}
        </span>
      ) : null}
    </span>
  )
  if (!event.href) return <div className={rowLink}>{body}</div>
  return (
    <Link href={event.href} className={rowLink}>
      {body}
    </Link>
  )
}

export type DaySheetEvent = {
  id: string
  /** `null` cuando la tarjeta ya es la vista: el evento de otro vendedor no abre un detalle vacío. */
  href: string | null
  title: string
  /** Vendedor, a la derecha del nombre del cliente. */
  aside?: string
  detail: string
}
export type DaySheetBlock = { id: string; title: string; detail: string; action: ReactNode }

export function DaySheet({
  title,
  closeHref,
  reserveHref,
  events,
  blocks = [],
  blockHref = null,
  mode = 'dialog',
}: {
  title: string
  closeHref: string
  reserveHref: string
  events: DaySheetEvent[]
  blocks?: DaySheetBlock[]
  blockHref?: string | null
  /** `resumen`: el panel siempre visible en `lg` (no es diálogo, sin Cerrar ni Escape). */
  mode?: 'dialog' | 'resumen'
}) {
  const dialog = mode === 'dialog'
  return (
    <aside
      {...(dialog ? { role: 'dialog' as const } : {})}
      aria-labelledby="dia-titulo"
      className={dialog ? panelFrame : 'lg:border-l lg:border-border lg:pl-5'}
    >
      {dialog ? (
        <>
          <PanelEscape closeHref={closeHref} />
          <PanelHeader titleId="dia-titulo" title={title} closeHref={closeHref} />
        </>
      ) : (
        <h2 id="dia-titulo" className="text-lg font-semibold [overflow-wrap:anywhere]">
          {title}
        </h2>
      )}
      <ul className={cn('mt-related', listStackClass)}>
        {events.map((event) => (
          <li key={event.id}>
            <EventCard event={event} />
          </li>
        ))}
        {blocks.map((block) => (
          <li key={block.id} className={insetRowClass}>
            <span className="block font-semibold [overflow-wrap:anywhere]">{block.title}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{block.detail}</span>
            {block.action}
          </li>
        ))}
        {events.length === 0 && blocks.length === 0 ? (
          <li className="py-3 text-muted-foreground">Sin eventos este día.</li>
        ) : null}
      </ul>
      {events.length === 0 && blocks.length === 0 ? null : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={reserveHref} className={buttonVariants()}>
            Nueva reserva
          </Link>
          {blockHref ? (
            <Link href={blockHref} className={cn(buttonVariants({ variant: 'outline' }))}>
              Bloquear esta fecha
            </Link>
          ) : null}
        </div>
      )}
    </aside>
  )
}
