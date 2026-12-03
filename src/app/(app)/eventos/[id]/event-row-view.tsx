import Link from 'next/link'
import { Calendar, ChevronLeft, Clock, MapPin, UserRound } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatLongDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import { EVENT_STATUS_PAINT } from '@/modules/scheduling/status-paint'
import type { EventScheduleItem } from '@/modules/events/visibility'

const STATUS_TONE: Record<EventStatus, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = {
  DRAFT: 'neutral',
  QUOTED: 'neutral',
  HOLD: 'warning',
  CONFIRMED: 'info',
  COMPLETED: 'success',
  CANCELLED: 'danger',
  EXPIRED: 'warning',
}

export type EventRowDetail = Extract<EventScheduleItem, { visibility: 'row' }>

export function EventRowView({ row }: { row: EventRowDetail }) {
  const schedule =
    row.startLocal && row.endLocal
      ? `${row.startLocal} a ${row.endLocal}${row.endsNextDay ? ' del día siguiente' : ''}`
      : null

  return (
    <div className="mx-auto w-full max-w-lg space-y-6 px-4 py-6">
      <Link
        href="/calendario"
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        Volver al calendario
      </Link>

      <section className="space-y-3">
        <p>
          <Badge tone={STATUS_TONE[row.status]} filled className="rounded-full">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            {EVENT_STATUS_PAINT[row.status].label}
          </Badge>
        </p>
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <Calendar
            className="mt-0.5 size-3.5 shrink-0 text-primary-on-page"
            aria-hidden="true"
          />
          <span className="font-medium text-foreground">
            {formatLongDate(row.eventDate as LocalDate)}
          </span>
        </p>
        {schedule ? (
          <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
            <Clock className="mt-0.5 size-3.5 shrink-0 text-primary-on-page" aria-hidden="true" />
            <span>{schedule}</span>
          </p>
        ) : null}
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary-on-page" aria-hidden="true" />
          <span className="[overflow-wrap:anywhere]">{row.venueName}</span>
        </p>
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <UserRound className="mt-0.5 size-3.5 shrink-0 text-primary-on-page" aria-hidden="true" />
          <span className="[overflow-wrap:anywhere]">{row.sellerName}</span>
        </p>
      </section>
    </div>
  )
}