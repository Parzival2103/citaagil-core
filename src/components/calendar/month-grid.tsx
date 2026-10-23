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
    <div className="lg:max-w-[46rem]">
      <ul className="mb-3 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[0.8125rem]">
        {legend.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <span
              className={`size-1.5 shrink-0 rounded-full ${item.className}`}
              aria-hidden="true"
            />
            {item.label}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-7">
        {WEEKDAYS.map((name) => (
          <span key={name} className="px-0.5 pb-1 text-xs text-muted-foreground">
            {name}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: leadingBlanks }, (_, index) => (
          <span
            key={`blank-${index}`}
            className={cn('border-t border-border', index > 0 && 'border-l')}
          />
        ))}
        {days.map((day, index) => {
          const column = (leadingBlanks + index) % 7
          return (
            <Link
              key={day.iso}
              href={day.href}
              aria-label={day.ariaLabel}
              aria-current={day.today ? 'date' : undefined}
              className={cn(
                'flex min-h-12 min-w-0 flex-col items-center gap-1 border-t border-border px-0.5 py-1 text-center sm:min-h-16 lg:min-h-28 lg:items-stretch lg:px-1.5',
                column !== 0 && 'border-l',
                day.selected && 'outline outline-2 -outline-offset-2 outline-primary-on-page',
              )}
            >
              <span
                className={cn(
                  'text-sm font-semibold tabular-nums lg:text-left',
                  day.today && 'text-primary-on-page',
                )}
              >
                {day.day}
              </span>
              <span
                className="flex min-h-1.5 justify-center gap-[3px] lg:justify-start"
                aria-hidden="true"
              >
                {day.dots.map((dot) => (
                  <span key={dot.id} className={`size-1.5 rounded-full ${dot.className}`} />
                ))}
              </span>
              {day.labels?.length ? (
                <span
                  className="hidden min-w-0 flex-col gap-0.5 text-left text-xs text-muted-foreground lg:flex"
                  aria-hidden="true"
                >
                  {day.labels.map((label) => (
                    <span key={label} className="truncate">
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
