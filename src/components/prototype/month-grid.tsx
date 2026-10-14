import Link from 'next/link'
import { cn } from 'cn'

const WEEKDAYS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'] as const

const LEGEND = [
  { label: 'Apartado', className: 'bg-warning' },
  { label: 'Confirmado', className: 'bg-info' },
  { label: 'Realizado', className: 'bg-success' },
  { label: 'Bloqueo', className: 'bg-muted-foreground' },
] as const

export type MonthDot = { id: string; className: string }

export type MonthDay = {
  iso: string
  day: number
  href: string
  ariaLabel: string
  today: boolean
  selected: boolean
  dots: MonthDot[]
}

export function MonthGrid({ leadingBlanks, days }: { leadingBlanks: number; days: MonthDay[] }) {
  return (
    <div>
      <ul className="mb-3 flex list-none flex-wrap gap-x-4 gap-y-2 p-0 text-[0.8125rem]">
        {LEGEND.map((item) => (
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
              aria-current={day.selected ? 'date' : undefined}
              className={cn(
                'flex aspect-square min-h-11 flex-col items-center gap-1 border-t border-border px-0.5 py-1 text-center',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                column !== 0 && 'border-l',
                day.selected && 'outline outline-1 -outline-offset-1 outline-primary',
              )}
            >
              <span
                className={cn(
                  'text-sm font-semibold tabular-nums',
                  day.today && 'text-primary-on-page',
                )}
              >
                {day.day}
              </span>
              <span className="flex min-h-1.5 justify-center gap-[3px]" aria-hidden="true">
                {day.dots.map((dot) => (
                  <span key={dot.id} className={`size-1.5 rounded-full ${dot.className}`} />
                ))}
              </span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
