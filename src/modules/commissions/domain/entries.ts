import { applyBps, type Cents } from '@/lib/money'

/** V3 produce estos tres; `MANUAL_ADJ` y `PAYOUT` llegan con V6. */
export type EntryKind = 'ACCRUAL' | 'REVERSAL' | 'REFUND_ADJ'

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
