import type { LocalDate } from '@/lib/time'
import { ScheduleList, ScheduleRow } from '@/components/ui/schedule-row'

export type AgendaItem = {
  id: string
  href: string
  day: string
  title: string
  /** Estado, en una línea propia. */
  meta?: string
  /** Franja del estado. El nombre sigue en `meta`. */
  mark?: string
  detail: string
}

export function AgendaList({ items, note }: { items: AgendaItem[]; note: string }) {
  return (
    <div>
      <ScheduleList>
        {items.map((item) => (
          <ScheduleRow
            key={item.id}
            href={item.href}
            date={item.day as LocalDate}
            title={item.title}
            {...(item.meta ? { meta: item.meta } : {})}
            {...(item.mark ? { mark: item.mark } : {})}
            detail={item.detail}
            tone="flush"
          />
        ))}
      </ScheduleList>
      <p className="mt-3 text-sm text-muted-foreground">{note}</p>
    </div>
  )
}
