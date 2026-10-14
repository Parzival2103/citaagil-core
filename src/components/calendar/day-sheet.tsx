import Link from 'next/link'

export const sheetFrame =
  'fixed inset-x-0 bottom-14 z-30 max-h-[70%] overflow-auto border-t border-foreground bg-card p-4 md:static md:inset-auto md:z-auto md:max-h-none md:overflow-visible md:border-t-0 md:border-l md:border-border md:bg-transparent md:p-0 md:pl-5'

const rowLink =
  'block min-h-11 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

export type DaySheetEvent = { id: string; href: string; title: string; detail: string }

export function DaySheet({
  title,
  closeHref,
  reserveHref,
  events,
}: {
  title: string
  closeHref: string
  reserveHref: string
  events: DaySheetEvent[]
}) {
  return (
    <aside role="dialog" aria-labelledby="dia-titulo" className={sheetFrame}>
      <Link
        href={closeHref}
        className="inline-flex min-h-11 items-center font-semibold text-primary-on-page focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
        {events.length === 0 ? (
          <li className="py-3 text-muted-foreground">Sin eventos este día.</li>
        ) : null}
      </ul>
      <Link
        href={reserveHref}
        className="mt-4 inline-flex min-h-11 items-center bg-primary px-3.5 font-semibold text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Nueva reserva
      </Link>
    </aside>
  )
}
