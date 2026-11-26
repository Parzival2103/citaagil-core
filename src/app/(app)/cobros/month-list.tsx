'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from 'cn'
import { formatLongDate } from '@/lib/calendar-format'
import { groupByDay, splitRecent } from './lens-list'
import { MovementCard, formatSignedAmount, type MovementRowView } from './movement-card'

type CardProps = {
  timeZone: string
  customerByEvent: Record<string, string>
  onSelect: (row: MovementRowView) => void
}

function Cards({ rows, ...card }: CardProps & { rows: MovementRowView[] }) {
  return (
    <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      {rows.map((row) => (
        <MovementCard key={`${row.source}-${row.sourceId}`} row={row} {...card} />
      ))}
    </ul>
  )
}

/** Los 5 movimientos más recientes del mes y, tras «Ver todos», el resto por día plegado (H-0030). */
export function MonthList({ rows, ...card }: CardProps & { rows: MovementRowView[] }) {
  const [open, setOpen] = useState(false)
  const { recent, rest } = splitRecent(rows)
  const groups = groupByDay(rest, card.timeZone)
  return (
    <div className="grid min-w-0 gap-2">
      <Cards rows={recent} {...card} />
      {rest.length > 0 ? (
        <>
          {open ? (
            <div className="grid min-w-0 gap-2">
              {groups.map((group) => (
                <details
                  key={group.day}
                  className="min-w-0 rounded-card bg-card shadow-sm ring-1 ring-foreground/10"
                >
                  <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm font-semibold">
                    <span className="min-w-0 first-letter:uppercase">
                      {formatLongDate(group.day)} · {group.rows.length}{' '}
                      {group.rows.length === 1 ? 'movimiento' : 'movimientos'}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 tabular-nums',
                        group.net >= 0n ? 'text-success' : 'text-[var(--danger)]',
                      )}
                    >
                      {formatSignedAmount(group.net)}
                    </span>
                  </summary>
                  <div className="p-2">
                    <Cards rows={group.rows} {...card} />
                  </div>
                </details>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((current) => !current)}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-primary-on-page"
          >
            {open ? 'Ver menos' : `Ver todos (${rows.length})`}
            <ChevronDown
              aria-hidden="true"
              className={cn(
                'size-4 transition-transform duration-300 ease-[var(--motion-ease)] motion-reduce:transition-none',
                open && 'rotate-180',
              )}
            />
          </button>
        </>
      ) : null}
    </div>
  )
}

/** Cobros del mes de eventos de otros meses: liquidez, no entra en el resultado (D-33). */
export function OtherMonths({
  rows,
  total,
  ...card
}: CardProps & { rows: MovementRowView[]; total: string }) {
  if (rows.length === 0) return null
  return (
    <details className="min-w-0 rounded-card bg-card shadow-sm ring-1 ring-foreground/10">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm font-semibold">
        <span className="min-w-0">Dinero de otros meses (liquidez)</span>
        <span className="shrink-0 tabular-nums">{formatSignedAmount(BigInt(total))}</span>
      </summary>
      <p className="px-3 pb-2 text-sm text-muted-foreground">No entra en el resultado.</p>
      <div className="p-2">
        <Cards rows={rows} {...card} />
      </div>
    </details>
  )
}
