'use client'

import { useMemo, useState } from 'react'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { movementLabel, type CashSource, type ExpenseCategory } from '@/modules/reports/domain/cash'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { filterMovementsByType, MovementsTypeFilter, type MovementTypeFilter } from './movements-filter'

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
  beneficiaryName: string | null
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
}: {
  rows: MovementRowView[]
  timeZone: string
  monthName: string
  customerByEvent: Record<string, string>
  showExpensesFilter: boolean
}) {
  const [tipo, setTipo] = useState<MovementTypeFilter>('all')
  const filtered = useMemo(() => filterMovementsByType(rows, tipo), [rows, tipo])

  const byDay = new Map<string, MovementRowView[]>()
  for (const row of filtered) {
    const day = instantToLocal(new Date(row.effectiveAt), timeZone).date
    const bucket = byDay.get(day)
    if (bucket) bucket.push(row)
    else byDay.set(day, [row])
  }
  const days = [...byDay.keys()].sort()

  return (
    <div className="grid gap-4">
      <MovementsTypeFilter showExpenses={showExpensesFilter} value={tipo} onChange={setTipo} />
      {rows.length === 0 ? (
        <p className="text-muted-foreground">Sin movimientos en {monthName}.</p>
      ) : filtered.length === 0 ? (
        <p className="text-muted-foreground">Sin movimientos de este tipo en {monthName}.</p>
      ) : (
        <div className="grid gap-6">
          {days.map((day) => (
            <section key={day}>
              <h3 className="mb-2 text-sm font-semibold text-muted-foreground">
                {formatLongDate(day as LocalDate)}
              </h3>
              <ul className="grid gap-2">
                {byDay.get(day)!.map((row) => {
                  const effectiveDay = instantToLocal(new Date(row.effectiveAt), timeZone).date
                  const recordedDay = instantToLocal(new Date(row.recordedAt), timeZone).date
                  const detail =
                    row.concept ??
                    (row.eventId ? customerByEvent[row.eventId] : null) ??
                    ''
                  const signedAmount = BigInt(row.signedAmount)
                  return (
                    <li
                      key={`${row.source}-${row.sourceId}`}
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-md border border-border px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">
                          {movementLabel({
                            source: row.source,
                            category: row.category,
                            beneficiaryName: row.beneficiaryName,
                          })}
                        </p>
                        {detail ? (
                          <p className="truncate text-sm text-muted-foreground">{detail}</p>
                        ) : null}
                        {recordedDay !== effectiveDay ? (
                          <p className="text-xs text-muted-foreground">
                            Capturado el {formatLongDate(recordedDay as LocalDate)}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-right text-sm">
                        <p className="text-muted-foreground">{PAYMENT_METHOD_LABEL[row.method]}</p>
                        <p className="font-semibold tabular-nums">{formatSignedAmount(signedAmount)}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
