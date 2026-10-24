import { ValidationError } from '@/lib/errors'
import { applyBps, type Cents } from '@/lib/money'

/** V3 produce estos tres; `MANUAL_ADJ` y `PAYOUT` llegan con V6. */
export type EntryKind = 'ACCRUAL' | 'REVERSAL' | 'REFUND_ADJ' | 'MANUAL_ADJ' | 'PAYOUT'

export type EntryDraft = {
  kind: EntryKind
  beneficiaryUserId: string
  rateBps: number
  amount: Cents
  baseAmount: Cents
}

/** §5.6: Σ `baseAmount` de los asientos vigentes (los negativos liberan base). */
export function consumedBase(entries: readonly { baseAmount: Cents }[]): Cents {
  return entries.reduce((sum, e) => sum + e.baseAmount, 0n)
}

/**
 * §5.6 / D-19: `baseAmount = min(pago, max(contratado − baseConsumida, 0))`; la tasa es la congelada
 * en el evento y el beneficiario el vendedor actual. Siempre hay un ACCRUAL por pago, aunque sea 0.
 */
export function accrualFor(p: {
  paymentAmount: Cents
  contracted: Cents
  consumedBase: Cents
  rateBps: number
  beneficiaryUserId: string
}): EntryDraft {
  const available = p.contracted - p.consumedBase
  const baseAmount = available <= 0n ? 0n : p.paymentAmount < available ? p.paymentAmount : available
  return {
    kind: 'ACCRUAL',
    beneficiaryUserId: p.beneficiaryUserId,
    rateBps: p.rateBps,
    baseAmount,
    amount: applyBps(baseAmount, p.rateBps),
  }
}

/** I-07: la anulación copia el asiento origen en negativo exacto, nunca el vendedor actual. */
export function reversalOf(accrual: {
  beneficiaryUserId: string
  rateBps: number
  amount: Cents
  baseAmount: Cents
}): EntryDraft {
  return {
    kind: 'REVERSAL',
    beneficiaryUserId: accrual.beneficiaryUserId,
    rateBps: accrual.rateBps,
    amount: -accrual.amount,
    baseAmount: -accrual.baseAmount,
  }
}

/** `comisionSobreBase` (§5.6): el contratado bajó por debajo de la base ya comisionada. */
export function isOverBase(contracted: Cents, consumed: Cents): boolean {
  return consumed > contracted
}

/**
 * §5.6: `baseLiberada = min(devolución, ACCRUAL.baseAmount + Σ base de REFUND_ADJ previos del pago)`
 * (los previos son negativos; las anulaciones de devolución los compensan). Las devoluciones liberan
 * primero la base comisionada; devolver un exceso sin base no genera ajuste (`null`).
 */
export function refundAdjFor(p: {
  refundAmount: Cents
  accrual: { beneficiaryUserId: string; rateBps: number; baseAmount: Cents }
  priorRefundAdjBase: Cents
}): EntryDraft | null {
  const remaining = p.accrual.baseAmount + p.priorRefundAdjBase
  const released =
    remaining <= 0n ? 0n : p.refundAmount < remaining ? p.refundAmount : remaining
  if (released === 0n) return null
  return {
    kind: 'REFUND_ADJ',
    beneficiaryUserId: p.accrual.beneficiaryUserId,
    rateBps: p.accrual.rateBps,
    baseAmount: -released,
    amount: -applyBps(released, p.accrual.rateBps),
  }
}

/** `RefundVoid` (§5.6): el inverso exacto del ajuste, con el mismo tipo, beneficiario y tasa. */
export function inverseOf(entry: EntryDraft): EntryDraft {
  return { ...entry, amount: -entry.amount, baseAmount: -entry.baseAmount }
}

export function manualAdj(p: {
  beneficiaryUserId: string
  rateBps: number
  amount: Cents
}): EntryDraft {
  if (p.amount === 0n) {
    throw new ValidationError('El importe debe ser distinto de cero', 'amount')
  }
  return {
    kind: 'MANUAL_ADJ',
    beneficiaryUserId: p.beneficiaryUserId,
    rateBps: p.rateBps,
    amount: p.amount,
    baseAmount: 0n,
  }
}

export function payoutEntry(p: { beneficiaryUserId: string; amount: Cents }): EntryDraft {
  return {
    kind: 'PAYOUT',
    beneficiaryUserId: p.beneficiaryUserId,
    rateBps: 0,
    amount: -p.amount,
    baseAmount: 0n,
  }
}

export function sellerBalance(entries: readonly { amount: Cents }[]): Cents {
  return entries.reduce((sum, e) => sum + e.amount, 0n)
}
