import Link from 'next/link'

export type AgendaItem = {
  id: string
  href: string
  showDate: boolean
  day: string
  weekday: string
  month: string
  dateLabel: string
  title: string
  detail: string
}

export function AgendaList({ items, note }: { items: AgendaItem[]; note: string }) {
  return (
    <div>
      <ul>
        {items.map((item) => (
          <li key={item.id} className="border-t border-border">
            <Link
              href={item.href}
              className="grid min-h-11 grid-cols-[10.5rem_minmax(0,1fr)] items-center gap-3 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-3xl leading-none">
                {item.showDate ? (
                  <>
                    <span className="block font-semibold tabular-nums">{item.day}</span>
                    <span className="mt-1 block font-semibold whitespace-nowrap text-muted-foreground">
                      {item.weekday} {item.month}
                    </span>
                  </>
                ) : (
                  <span className="sr-only">{item.dateLabel}</span>
                )}
              </span>
              <span className="min-w-0">
                <span className="block font-medium break-words">{item.title}</span>
                <span className="mt-0.5 block break-words text-muted-foreground">
                  {item.detail}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted-foreground">{note}</p>
    </div>
  )
}
