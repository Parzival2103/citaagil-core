'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { cn } from 'cn'
import { formatLongDate } from '@/lib/calendar-format'
import { instantToLocal, type LocalDate } from '@/lib/time'
import {
  filterMovementsByMethod,
  filterMovementsByType,
  MovementsMethodFilter,
  MovementsTypeFilter,
  type MovementMethodFilter,
  type MovementTypeFilter,
} from './movements-filter'
import { MovementDetail } from './movement-detail'
import { MonthList, OtherMonths } from './month-list'
import { MovementCard, formatSignedAmount, type MovementRowView } from './movement-card'

export type { MovementRowView } from './movement-card'

function dayNet(rows: MovementRowView[]): bigint {
  return rows.reduce((sum, row) => sum + BigInt(row.signedAmount), 0n)
}

export function MovementsView({
  rows,
  timeZone,
  monthName,
  customerByEvent,
  showExpensesFilter,
  canReverse,
  canBackdate,
  today,
  mode = 'day',
  otherMonthsTotal = '0',
  emptyAction,
}: {
  rows: MovementRowView[]
  timeZone: string
  monthName: string
  customerByEvent: Record<string, string>
  showExpensesFilter: boolean
  canReverse: boolean
  canBackdate: boolean
  today: string
  mode?: 'day' | 'month'
  otherMonthsTotal?: string
  emptyAction?: { href: string; label: string }
}) {
  const [tipo, setTipo] = useState<MovementTypeFilter>('all')
  const [metodo, setMetodo] = useState<MovementMethodFilter>('all')
  const [selected, setSelected] = useState<MovementRowView | null>(null)
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({})
  const filtered = useMemo(
    () => filterMovementsByMethod(filterMovementsByType(rows, tipo), metodo),
    [rows, tipo, metodo],
  )

  const byDay = new Map<string, MovementRowView[]>()
  for (const row of filtered) {
    const day = instantToLocal(new Date(row.effectiveAt), timeZone).date
    const bucket = byDay.get(day)
    if (bucket) bucket.push(row)
    else byDay.set(day, [row])
  }
  const days = [...byDay.keys()].sort()
  const monthRows = filtered.filter((row) => row.bucket !== 'OTHER')
  const otherRows = filtered.filter((row) => row.bucket === 'OTHER')

  return (
    <div className="grid min-w-0 gap-4">
      <MovementDetail
        row={selected}
        registeredByName={selected?.registeredByName ?? null}
        timeZone={timeZone}
        open={selected !== null}
        onOpenChange={(next) => {
          if (!next) setSelected(null)
        }}
        canReverse={canReverse}
        canVoidExpense={selected?.canVoidExpense ?? false}
        canBackdate={canBackdate}
        today={today}
        paymentAmount={selected?.paymentAmount ?? null}
        paymentAvailable={selected?.paymentAvailable ?? null}
      />
      <div className="grid min-w-0 max-w-full grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
        <MovementsTypeFilter
          showExpenses={showExpensesFilter}
          showCommissions={mode === 'day'}
          showGuarantees={mode === 'day'}
          value={tipo}
          onChange={setTipo}
        />
        <MovementsMethodFilter value={metodo} onChange={setMetodo} />
      </div>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">
          Sin movimientos en {monthName}.
          {emptyAction ? (
            <>
              {' '}
              <Link href={emptyAction.href} className="font-semibold text-primary-on-page">
                {emptyAction.label}
              </Link>
            </>
          ) : null}
        </p>
      ) : filtered.length === 0 ? (
        <p className="text-muted-foreground">Sin movimientos con estos filtros en {monthName}.</p>
      ) : mode === 'month' ? (
        <div className="grid min-w-0 gap-4">
          {monthRows.length === 0 ? (
            <p className="text-muted-foreground">
              {tipo === 'all' && metodo === 'all'
                ? `Sin movimientos de eventos en ${monthName}.`
                : `Sin movimientos con estos filtros en ${monthName}.`}
            </p>
          ) : (
            <MonthList
              rows={monthRows}
              timeZone={timeZone}
              customerByEvent={customerByEvent}
              onSelect={setSelected}
            />
          )}
          <OtherMonths
            rows={otherRows}
            total={otherMonthsTotal}
            timeZone={timeZone}
            customerByEvent={customerByEvent}
            onSelect={setSelected}
          />
        </div>
      ) : (
        <div className="grid min-w-0 gap-6">
          {days.map((day) => (
            <section key={day} className="grid gap-2">
              <div className="flex items-baseline justify-between gap-3 px-1">
                <h3 className="text-sm font-semibold first-letter:uppercase">
                  {formatLongDate(day as LocalDate)}
                </h3>
                <p
                  className={`shrink-0 text-sm font-semibold tabular-nums ${
                    dayNet(byDay.get(day)!) >= 0n ? 'text-success' : 'text-[var(--danger)]'
                  }`}
                >
                  {formatSignedAmount(dayNet(byDay.get(day)!))}
                </p>
              </div>
              <DayMovements
                rows={byDay.get(day)!}
                open={openDays[day] ?? false}
                onToggle={() => setOpenDays((current) => ({ ...current, [day]: !current[day] }))}
                timeZone={timeZone}
                customerByEvent={customerByEvent}
                onSelect={setSelected}
              />
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

const PREVIEW = 5

function DayMovements({
  rows,
  open,
  onToggle,
  timeZone,
  customerByEvent,
  onSelect,
}: {
  rows: MovementRowView[]
  open: boolean
  onToggle: () => void
  timeZone: string
  customerByEvent: Record<string, string>
  onSelect: (row: MovementRowView) => void
}) {
  const preview = rows.slice(0, PREVIEW)
  const extra = rows.slice(PREVIEW)
  return (
    <div className="grid min-w-0 gap-2">
      <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
        {preview.map((row) => (
          <MovementCard
            key={`${row.source}-${row.sourceId}`}
            row={row}
            timeZone={timeZone}
            customerByEvent={customerByEvent}
            onSelect={onSelect}
          />
        ))}
      </ul>
      {extra.length > 0 ? (
        <>
          <div
            className={cn(
              'grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--motion-ease)] motion-reduce:transition-none',
              open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
            )}
          >
            <ul className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] gap-2 overflow-hidden">
              {extra.map((row) => (
                <MovementCard
                  key={`${row.source}-${row.sourceId}`}
                  row={row}
                  timeZone={timeZone}
                  customerByEvent={customerByEvent}
                  onSelect={onSelect}
                />
              ))}
            </ul>
          </div>
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-primary-on-page"
          >
            {open ? 'Ver menos' : `Ver ${extra.length} más`}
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
