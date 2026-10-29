import Link from 'next/link'
import { cn } from 'cn'

const WEEKDAYS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'] as const

export type MonthDot = { id: string; className: string }
export type MonthDay = {
  iso: string
  day: number
  href: string
  ariaLabel: string
  today: boolean
  selected: boolean
  /** Anterior a hoy en la zona de la empresa: se ve apagado, pero sigue abriendo el día. */
  past: boolean
  dots: MonthDot[]
  /** Hasta 2 etiquetas ya recortadas; solo se ven en `lg`. */
  labels?: string[]
}
export type LegendItem = { label: string; className: string }

export function MonthGrid({
  leadingBlanks,
  days,
  legend,
}: {
  leadingBlanks: number
  days: MonthDay[]
  legend: LegendItem[]
}) {
  return (
    <div className="@container">
      <ul className="mb-3 flex list-none flex-wrap gap-2 p-0 text-[0.8125rem]">
        {legend.map((item) => (
          <li
            key={item.label}
            className="inline-flex items-center gap-1.5 rounded-full bg-background px-2.5 py-1"
          >
            <span
              className={`size-3 shrink-0 rounded-full ${item.className}`}
              aria-hidden="true"
            />
            {item.label}
          </li>
        ))}
      </ul>
      <div className="mb-1 grid grid-cols-7 gap-1">
        {WEEKDAYS.map((name) => (
          <span key={name} className="text-center text-xs text-muted-foreground">
            {name}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: leadingBlanks }, (_, index) => (
          <span key={`blank-${index}`} aria-hidden="true" />
        ))}
        {days.map((day) => {
          return (
            <Link
              key={day.iso}
              href={day.href}
              aria-label={day.ariaLabel}
              aria-current={day.today ? 'date' : undefined}
              className={cn(
                'flex min-h-11 min-w-0 flex-col items-center gap-1 rounded-tile px-0.5 py-1.5 text-center',
                '@min-[30rem]:min-h-[clamp(2.75rem,12cqw,5.5rem)] @min-[30rem]:items-stretch @min-[30rem]:px-1.5',
                day.selected
                  ? 'bg-primary/15 ring-2 ring-primary-on-page ring-inset'
                  : day.today
                    ? 'bg-primary/10'
                    : day.past
                      ? 'bg-muted text-muted-foreground'
                      : 'bg-background',
              )}
            >
              <span
                className={cn(
                  'text-sm font-semibold tabular-nums @min-[30rem]:text-left',
                  day.today && 'text-primary-on-page',
                )}
              >
                {day.day}
              </span>
              <span
                className="flex min-h-3 flex-wrap justify-center gap-[3px] @min-[30rem]:justify-start"
                aria-hidden="true"
              >
                {day.dots.map((dot) => (
                  <span key={dot.id} className={`size-3 shrink-0 rounded-full ${dot.className}`} />
                ))}
              </span>
              {day.labels?.length ? (
                <span
                  className="hidden min-w-0 flex-col gap-0.5 text-left text-xs text-muted-foreground @min-[30rem]:flex"
                  aria-hidden="true"
                >
                  {day.labels.map((label, index) => (
                    <span key={`${day.iso}-${index}`} className="truncate">
                      {label}
                    </span>
                  ))}
                </span>
              ) : null}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
