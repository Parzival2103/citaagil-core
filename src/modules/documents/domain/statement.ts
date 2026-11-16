import { formatShortDate } from '@/lib/calendar-format'
import type { Cents } from '@/lib/money'
import { instantToLocal } from '@/lib/time'
import { METHOD_LABEL } from './labels'

export type StatementPayment = {
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  paidAt: Date
  reference: string | null
  reversal: { at: Date } | null
}
export type StatementRefund = { amount: Cents; refundedAt: Date; void: { at: Date } | null }
/** Fecha corta con año, en la zona dada: la misma en movimientos y abonos de la foto. */
export function shortDateLabel(at: Date, timeZone: string): string {
  const date = instantToLocal(at, timeZone).date
  return `${formatShortDate(date)} ${date.slice(0, 4)}`
}

export type StatementMovement = { dateLabel: string; concept: string; amount: string }

/**
 * Movimientos del estado de cuenta, cada uno en su fecha efectiva y en la zona del evento. Una
 * anulación es su propio renglón con signo contrario, así Σ amount = cobrado (§3.4).
 */
export function statementMovements(
  payments: readonly StatementPayment[],
  refunds: readonly StatementRefund[],
  timeZone: string,
): StatementMovement[] {
  const rows: { at: Date; order: number; concept: string; amount: Cents }[] = []
  for (const p of payments) {
    const method = METHOD_LABEL[p.method]
    rows.push({
      at: p.paidAt,
      order: rows.length,
      concept: `Abono · ${method}${p.reference ? ` · ${p.reference}` : ''}`,
      amount: p.amount,
    })
    if (p.reversal) {
      rows.push({
        at: p.reversal.at,
        order: rows.length,
        concept: 'Abono anulado',
        amount: -p.amount,
      })
    }
  }
  for (const r of refunds) {
    rows.push({ at: r.refundedAt, order: rows.length, concept: 'Devolución', amount: -r.amount })
    if (r.void) {
      rows.push({
        at: r.void.at,
        order: rows.length,
        concept: 'Devolución anulada',
        amount: r.amount,
      })
    }
  }
  rows.sort((a, b) => a.at.getTime() - b.at.getTime() || a.order - b.order)
  return rows.map((r) => ({
    dateLabel: shortDateLabel(r.at, timeZone),
    concept: r.concept,
    amount: r.amount.toString(),
  }))
}
