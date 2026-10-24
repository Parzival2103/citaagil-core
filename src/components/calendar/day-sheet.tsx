import type { ReactNode } from 'react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { insetRowClass, listStackClass } from '@/components/ui/surface'
import { cn } from 'cn'
import { PanelEscape } from './panel-escape'

/** Marco compartido por el panel del día, la captura rápida y el bloqueo: no modal, una sola instancia. */
export const panelFrame =
  'fixed inset-x-0 bottom-[var(--bottom-nav-h)] z-30 max-h-[min(70dvh,40rem)] overflow-auto overscroll-contain border-t border-border-control bg-card p-4 md:static md:inset-auto md:z-auto md:max-h-none md:overflow-visible md:border-t-0 md:border-l md:border-border md:bg-transparent md:p-0 md:pl-5'

const rowLink = insetRowClass

export type DaySheetEvent = { id: string; href: string; title: string; detail: string }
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
          <Link
            href={closeHref}
            className="inline-flex min-h-11 items-center font-semibold text-primary-on-page"
          >
            Cerrar
          </Link>
        </>
      ) : null}
      <h2 id="dia-titulo" className="text-lg font-semibold [overflow-wrap:anywhere]">
        {title}
      </h2>
      <ul className={cn('mt-related', listStackClass)}>
        {events.map((event) => (
          <li key={event.id}>
            <Link href={event.href} className={rowLink}>
              <span className="block font-semibold [overflow-wrap:anywhere]">{event.title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{event.detail}</span>
            </Link>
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
    </aside>
  )
}
