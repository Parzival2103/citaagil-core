'use client'

import { useId, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { cn } from 'cn'
import { buttonVariants } from '@/components/ui/button'
import { formatMonthTitle, monthNameOf } from '@/lib/calendar-format'

const MONTH_START_RE = /^(\d{4})-(\d{2})-01$/
const MONTHS_EACH_SIDE = 24

/** `YYYY-MM-01` desplazado `n` meses. Aritmética de enteros: no hay Date ni zona que importe. */
function shiftMonth(monthStart: string, n: number): string {
  const year = Number(monthStart.slice(0, 4))
  const month = Number(monthStart.slice(5, 7))
  const index = year * 12 + (month - 1) + n
  const y = Math.floor(index / 12)
  const m = (index % 12) + 1
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`
}

function monthLabel(monthStart: string): string {
  return `${monthNameOf(monthStart)} ${monthStart.slice(0, 4)}`
}

/** `base?…&mes=YYYY-MM-01`: pone el mes y conserva el resto de los parámetros recibidos. */
export function monthHref(base: string, params: URLSearchParams, monthStart: string): string {
  const next = new URLSearchParams(params)
  next.set('mes', monthStart)
  return `${base}?${next.toString()}`
}

/**
 * Meses que ofrece el selector: de 24 antes de `today` a 24 después, en orden y sin repetir.
 * Si `selected` cae fuera (un enlace viejo), se suma para que el selector no muestre otro mes.
 */
export function monthChoices(today: string, selected: string): { value: string; label: string }[] {
  const current = `${today.slice(0, 7)}-01`
  const values = new Set<string>()
  for (let n = -MONTHS_EACH_SIDE; n <= MONTHS_EACH_SIDE; n++) values.add(shiftMonth(current, n))
  if (MONTH_START_RE.test(selected)) values.add(selected)
  return [...values].sort().map((value) => ({ value, label: monthLabel(value) }))
}

/**
 * Flechas de mes anterior y siguiente con un selector en medio. `selected` y los hrefs son
 * `YYYY-MM-01`; Cobros y Reportes leen `?mes=YYYY-MM`, así que ahí `monthParam="month"`.
 * `children` (p. ej. «Hoy») va después de la flecha siguiente.
 */
export function MonthSwitch({
  base,
  params,
  today,
  selected,
  monthParam = 'start',
  className,
  children,
}: {
  base: string
  params: Record<string, string>
  today: string
  selected: string
  monthParam?: 'start' | 'month'
  className?: string
  children?: ReactNode
}) {
  const router = useRouter()
  const id = useId()
  const hrefFor = (monthStart: string) =>
    monthHref(
      base,
      new URLSearchParams(params),
      monthParam === 'month' ? monthStart.slice(0, 7) : monthStart,
    )
  const previous = shiftMonth(selected, -1)
  const next = shiftMonth(selected, 1)
  const arrowClass = cn(buttonVariants({ variant: 'outline', size: 'icon' }), 'rounded-full')

  return (
    <nav aria-label="Mes" className={cn('flex min-w-0 items-center gap-2', className)}>
      <Link
        href={hrefFor(previous)}
        aria-label={`Mes anterior, ${formatMonthTitle(previous)}`}
        className={arrowClass}
      >
        ‹
      </Link>
      <label htmlFor={id} className="sr-only">
        Mes
      </label>
      <select
        id={id}
        value={selected}
        onChange={(event) => router.push(hrefFor(event.target.value))}
        className="min-h-11 min-w-0 max-w-xs flex-1 truncate rounded-full bg-background px-4 text-base font-semibold capitalize text-foreground shadow-sm outline-none ring-1 ring-foreground/10 focus-visible:ring-[3px] focus-visible:ring-primary-on-page/40"
      >
        {monthChoices(today, selected).map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
      <Link
        href={hrefFor(next)}
        aria-label={`Mes siguiente, ${formatMonthTitle(next)}`}
        className={arrowClass}
      >
        ›
      </Link>
      {children}
    </nav>
  )
}
