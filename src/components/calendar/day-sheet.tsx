import type { ReactNode } from 'react'
import Link from 'next/link'

export const sheetFrame =
  'fixed inset-x-0 bottom-14 z-30 max-h-[70%] overflow-auto border-t border-foreground bg-card p-4 md:static md:inset-auto md:z-auto md:max-h-none md:overflow-visible md:border-t-0 md:border-l md:border-border md:bg-transparent md:p-0 md:pl-5'

const rowLink =
  'block min-h-11 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

export type DaySheetEvent = { id: string; href: string; title: string; detail: string }
export type DaySheetBlock = { id: string; title: string; detail: string; action: ReactNode }

export function DaySheet({
  title,
  closeHref,
  reserveHref,
  events,
  blocks = [],
  blockHref = null,
}: {
  title: string
  closeHref: string
  reserveHref: string
  events: DaySheetEvent[]
  blocks?: DaySheetBlock[]
  blockHref?: string | null
}) {
  return (
    <aside role="dialog" aria-labelledby="dia-titulo" className={sheetFrame}>
      <Link
        href={closeHref}
        className={`inline-flex min-h-11 items-center font-semibold text-primary-on-page ${focusRing}`}
      >
        Cerrar
      </Link>
      <h2 id="dia-titulo" className="text-xl font-semibold break-words">
        {title}
      </h2>
      <ul className="mt-2">
        {events.map((event) => (
          <li key={event.id} className="border-t border-border">
            <Link href={event.href} className={rowLink}>
              <span className="block font-semibold break-words">{event.title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{event.detail}</span>
            </Link>
          </li>
        ))}
        {blocks.map((block) => (
          <li key={block.id} className="border-t border-border py-3">
            <span className="block font-semibold break-words">{block.title}</span>
            <span className="mt-0.5 block text-sm text-muted-foreground">{block.detail}</span>
            {block.action}
          </li>
        ))}
        {events.length === 0 && blocks.length === 0 ? (
          <li className="py-3 text-muted-foreground">Sin eventos este día.</li>
        ) : null}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href={reserveHref}
          className={`inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground ${focusRing}`}
        >
          Nueva reserva
        </Link>
        {blockHref ? (
          <Link
            href={blockHref}
            className={`inline-flex min-h-11 items-center border border-border bg-card px-3.5 font-semibold ${focusRing}`}
          >
            Bloquear esta fecha
          </Link>
        ) : null}
      </div>
    </aside>
  )
}
