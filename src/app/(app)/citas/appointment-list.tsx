import Link from 'next/link'
import { ChevronRight, Clock, MapPin, UserRound } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { DateMark } from '@/components/ui/date-mark'
import { dayOf, formatLongDate, monthNameOf } from '@/lib/calendar-format'
import { addLocalDays, instantToLocal, type LocalDate } from '@/lib/time'
import { KIND_LABEL, STATUS_LABEL } from '@/modules/appointments/domain/labels'
import { appointmentListTitle, type AppointmentListRow } from '@/modules/appointments/queries'

const STATUS_TONE = {
  SCHEDULED: 'info',
  DONE: 'success',
  NO_SHOW: 'warning',
  CANCELLED: 'danger',
} as const

const STATUS_RAIL = {
  SCHEDULED: 'border-l-info',
  DONE: 'border-l-success',
  NO_SHOW: 'border-l-warning',
  CANCELLED: 'border-l-danger',
} as const

function dayTitle(date: LocalDate): string {
  const label = formatLongDate(date)
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function dayMonth(date: LocalDate): string {
  return `${dayOf(date)} de ${monthNameOf(date)}`
}

export function rangeCaption(vista: 'dia' | 'semana', start: LocalDate): string {
  if (vista === 'dia') return dayTitle(start)
  const end = addLocalDays(start, 6)
  const startYear = start.slice(0, 4)
  const endYear = end.slice(0, 4)
  if (startYear === endYear)
    return `Semana del ${dayMonth(start)} al ${dayMonth(end)} de ${endYear}`
  return `Semana del ${dayMonth(start)} de ${startYear} al ${dayMonth(end)} de ${endYear}`
}

export function citaCount(count: number): string {
  return count === 1 ? '1 cita' : `${count} citas`
}

export function AppointmentList({
  rows,
  showSeller,
}: {
  rows: AppointmentListRow[]
  showSeller: boolean
}) {
  const groups: { date: LocalDate; items: AppointmentListRow[] }[] = []
  for (const row of rows) {
    const date = instantToLocal(row.startsAt, row.timeZone).date
    const last = groups[groups.length - 1]
    if (last?.date === date) last.items.push(row)
    else groups.push({ date, items: [row] })
  }

  return (
    <div className="grid gap-5">
      {groups.map((group) => (
        <section key={group.date} aria-labelledby={`dia-${group.date}`} className="grid gap-2">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <h2 id={`dia-${group.date}`} className="text-base font-semibold">
              {dayTitle(group.date)}
            </h2>
            <span className="shrink-0 text-sm text-muted-foreground">
              {citaCount(group.items.length)}
            </span>
          </div>
          <div className="@container overflow-hidden rounded-card bg-card shadow-sm ring-1 ring-foreground/10">
            <ul className="divide-y divide-border">
              {group.items.map((row) => {
                const at = instantToLocal(row.startsAt, row.timeZone)
                const sellerLabel = row.visibility === 'full' ? row.seller.name : row.sellerName
                const venueLabel =
                  row.visibility === 'full'
                    ? (row.venue?.name ?? 'Sin salón')
                    : (row.venueName ?? 'Sin salón')
                return (
                  <li key={row.id}>
                    <Link
                      href={`/citas/${row.id}`}
                      className={`flex min-h-20 items-center gap-3 border-l-4 px-3 py-3 ${STATUS_RAIL[row.status]}`}
                    >
                      <span className="sr-only">{formatLongDate(at.date)}. </span>
                      <DateMark date={at.date} className="h-auto min-h-16 w-14 px-1 py-2.5" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">
                          {appointmentListTitle(row)}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                          <Clock
                            className="size-3.5 shrink-0 text-primary-on-page"
                            aria-hidden="true"
                          />
                          {at.time} · {KIND_LABEL[row.kind]}
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                          <MapPin
                            className="size-3.5 shrink-0 text-primary-on-page"
                            aria-hidden="true"
                          />
                          {venueLabel}
                        </span>
                        {showSeller ? (
                          <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground @min-[36rem]:hidden">
                            <UserRound
                              className="size-3.5 shrink-0 text-primary-on-page"
                              aria-hidden="true"
                            />
                            {sellerLabel}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        <Badge tone={STATUS_TONE[row.status]} filled>
                          {STATUS_LABEL[row.status]}
                        </Badge>
                        {showSeller ? (
                          <span className="hidden items-center gap-1.5 text-sm text-muted-foreground @min-[36rem]:inline-flex">
                            <UserRound
                              className="size-3.5 shrink-0 text-primary-on-page"
                              aria-hidden="true"
                            />
                            {sellerLabel}
                          </span>
                        ) : null}
                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      ))}
    </div>
  )
}
