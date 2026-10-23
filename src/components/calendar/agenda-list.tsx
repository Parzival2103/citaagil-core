import Link from 'next/link'

export type AgendaItem = {
  id: string
  href: string
  day: string
  dateLabel: string
  title: string
  detail: string
}

export function AgendaList({ items, note }: { items: AgendaItem[]; note: string }) {
  const groups: { day: string; dateLabel: string; items: AgendaItem[] }[] = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    if (last && last.day === item.day) last.items.push(item)
    else groups.push({ day: item.day, dateLabel: item.dateLabel, items: [item] })
  }
  return (
    <div>
      {groups.map((group) => (
        <section key={group.day} aria-label={group.dateLabel}>
          <h3 className="sticky top-0 z-10 border-b border-border bg-background py-2 text-sm font-semibold capitalize text-muted-foreground">
            {group.dateLabel}
          </h3>
          <ul>
            {group.items.map((item) => (
              <li key={item.id} className="border-b border-border last:border-b-0">
                <Link href={item.href} className="block min-h-11 py-3">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{item.title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground [overflow-wrap:anywhere]">
                    {item.detail}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-3 text-sm text-muted-foreground">{note}</p>
    </div>
  )
}
