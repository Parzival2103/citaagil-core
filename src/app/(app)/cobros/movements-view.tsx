'use client'

import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronDown } from 'lucide-react'
import { cn } from 'cn'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { movementLabel, type CashSource, type ExpenseCategory } from '@/modules/reports/domain/cash'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import {
  filterMovementsByMethod,
  filterMovementsByType,
  MovementsMethodFilter,
  MovementsTypeFilter,
  type MovementMethodFilter,
  type MovementTypeFilter,
} from './movements-filter'
import { MovementDetail } from './movement-detail'

export type MovementRowView = {
  source: CashSource
  sourceId: string
  signedAmount: string
  effectiveAt: string
  recordedAt: string
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  eventId: string | null
  category: ExpenseCategory | null
  concept: string | null
  note: string | null
  beneficiaryName: string | null
  factStatus: string
  registeredByName: string | null
  paymentAmount: string | null
  paymentAvailable: string | null
  reviewLine: string | null
  canVoidExpense: boolean
}

function dayNet(rows: MovementRowView[]): bigint {
  return rows.reduce((sum, row) => sum + BigInt(row.signedAmount), 0n)
}

function formatSignedAmount(cents: bigint): string {
  const sign = cents >= 0n ? '+' : '−'
  const abs = cents < 0n ? -cents : cents
  return `${sign}${formatMoney(abs)}`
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
}: {
  rows: MovementRowView[]
  timeZone: string
  monthName: string
  customerByEvent: Record<string, string>
  showExpensesFilter: boolean
  canReverse: boolean
  canBackdate: boolean
  today: string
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
        <MovementsTypeFilter showExpenses={showExpensesFilter} value={tipo} onChange={setTipo} />
        <MovementsMethodFilter value={metodo} onChange={setMetodo} />
      </div>
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Sin movimientos en {monthName}.</p>
      ) : filtered.length === 0 ? (
        <p className="text-muted-foreground">Sin movimientos con estos filtros en {monthName}.</p>
      ) : (
        <div className="grid min-w-0 gap-6">
          {days.map((day) => (
            <section key={day} className="grid gap-2">
              <div className="flex items-baseline justify-between gap-3 px-1">
                <h3 className="text-sm font-semibold capitalize">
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

function MovementCard({
  row,
  timeZone,
  customerByEvent,
  onSelect,
}: {
  row: MovementRowView
  timeZone: string
  customerByEvent: Record<string, string>
  onSelect: (row: MovementRowView) => void
}) {
  const effectiveDay = instantToLocal(new Date(row.effectiveAt), timeZone).date
  const recordedDay = instantToLocal(new Date(row.recordedAt), timeZone).date
  const detail = row.concept ?? (row.eventId ? customerByEvent[row.eventId] : null) ?? ''
  const signedAmount = BigInt(row.signedAmount)
  const inbound = signedAmount >= 0n
  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={() => onSelect(row)}
        className="flex w-full min-w-0 max-w-full items-center gap-3 rounded-card bg-card px-3 py-3 text-left shadow-sm ring-1 ring-foreground/10"
      >
        <span
          aria-hidden="true"
          className={`grid size-10 shrink-0 place-items-center rounded-full ${
            inbound
              ? 'bg-success/15 text-success'
              : 'bg-[color-mix(in_oklab,var(--danger)_14%,transparent)] text-[var(--danger)]'
          }`}
        >
          {inbound ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {movementLabel({
              source: row.source,
              category: row.category,
              beneficiaryName: row.beneficiaryName,
            })}
          </span>
          {detail ? (
            <span className="block truncate text-sm text-muted-foreground">{detail}</span>
          ) : null}
          <span className="block text-sm text-muted-foreground">
            {PAYMENT_METHOD_LABEL[row.method]}
          </span>
          {recordedDay !== effectiveDay ? (
            <span className="block text-xs text-muted-foreground">
              Capturado el {formatLongDate(recordedDay as LocalDate)}
            </span>
          ) : null}
        </span>
        <span
          className={`shrink-0 font-semibold tabular-nums ${
            inbound ? 'text-success' : 'text-[var(--danger)]'
          }`}
        >
          {formatSignedAmount(signedAmount)}
        </span>
      </button>
    </li>
  )
}
