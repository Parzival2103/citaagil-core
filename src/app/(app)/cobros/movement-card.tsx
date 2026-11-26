'use client'

import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { movementLabel, type CashSource, type ExpenseCategory } from '@/modules/reports/domain/cash'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'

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
  /** Fecha del evento del movimiento (solo en el modo mes); `null` si no tiene evento. */
  eventDate: string | null
  /** Clasificación del lente (solo en el modo mes); `null` en «Por día». */
  bucket: 'EVENT' | 'LOOSE' | 'OTHER' | null
}

export function formatSignedAmount(cents: bigint): string {
  const sign = cents >= 0n ? '+' : '−'
  const abs = cents < 0n ? -cents : cents
  return `${sign}${formatMoney(abs)}`
}

export function MovementCard({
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
          {row.eventDate ? (
            <span className="block text-xs text-muted-foreground">
              Evento del {formatLongDate(row.eventDate as LocalDate)}
            </span>
          ) : null}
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
