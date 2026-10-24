import type { LocalDate } from '@/lib/time'
import { listStackClass } from '@/components/ui/surface'
import { ScheduleRow } from '@/components/ui/schedule-row'

export type AgendaItem = {
  id: string
  href: string
  day: string
  title: string
  /** Estado, en una línea propia. */
  meta?: string
  detail: string
}

export function AgendaList({ items, note }: { items: AgendaItem[]; note: string }) {
  return (
    <div>
      <ul className={listStackClass}>
        {items.map((item) => (
          <ScheduleRow
            key={item.id}
            href={item.href}
            date={item.day as LocalDate}
            title={item.title}
            {...(item.meta ? { meta: item.meta } : {})}
            detail={item.detail}
            tone="inset"
          />
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">{note}</p>
    </div>
  )
}
