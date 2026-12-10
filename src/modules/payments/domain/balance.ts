import type { EventStatus } from '@/generated/prisma/enums'
import { applyBps, type Cents } from '@/lib/money'
import { addLocalDays, type LocalDate } from '@/lib/time'
import type { PaymentStatusName } from './review'

/** §3.4: el saldo se deriva de movimientos y nunca se guarda (I-04). */
export type Balance = {
  contracted: Cents
  collected: Cents
  exigible: Cents
  pending: Cents
  credit: Cents
}

export type DepositRule = { type: 'PERCENT' | 'FIXED'; value: bigint }

export function contracted(lines: readonly { amount: Cents; removedAt?: Date | null }[]): Cents {
  return lines.filter((l) => !l.removedAt).reduce((sum, l) => sum + l.amount, 0n)
}

/** §3.4: Σ pagos POSTED − Σ devoluciones POSTED. Nunca negativo: cada devolución ≤ disponible de su pago. */
export function collected(
  payments: readonly { amount: Cents; status: PaymentStatusName }[],
  refunds: readonly { amount: Cents; status: 'POSTED' | 'VOIDED' }[] = [],
): Cents {
  const paid = payments.filter((p) => p.status === 'POSTED').reduce((sum, p) => sum + p.amount, 0n)
  const returned = refunds
    .filter((r) => r.status === 'POSTED')
    .reduce((sum, r) => sum + r.amount, 0n)
  return paid - returned
}

/** V6a: dinero de abonos `PENDING_REVIEW`. Es informativo: nunca resta del pendiente ni entra al cobrado. */
export function reviewAmount(
  payments: readonly { amount: Cents; status: PaymentStatusName }[],
): Cents {
  return payments
    .filter((p) => p.status === 'PENDING_REVIEW')
    .reduce((sum, p) => sum + p.amount, 0n)
}

/** §3.4: lo que aún se puede devolver de un pago. Un pago anulado no tiene disponible. */
export function refundAvailable(
  payment: { amount: Cents; status: PaymentStatusName },
  refunds: readonly { amount: Cents; status: 'POSTED' | 'VOIDED' }[],
): Cents {
  if (payment.status !== 'POSTED') return 0n
  const returned = refunds
    .filter((r) => r.status === 'POSTED')
    .reduce((sum, r) => sum + r.amount, 0n)
  return payment.amount - returned
}

export function balanceOf(p: {
  status: EventStatus
  cancellationChargeAmount: Cents | null
  contracted: Cents
  collected: Cents
}): Balance {
  const exigible = p.status === 'CANCELLED' ? (p.cancellationChargeAmount ?? 0n) : p.contracted
  return {
    contracted: p.contracted,
    collected: p.collected,
    exigible,
    pending: exigible > p.collected ? exigible - p.collected : 0n,
    credit: p.collected > exigible ? p.collected - exigible : 0n,
  }
}

/** La regla del salón, si existe, gana sobre la de Settings. */
export function depositRuleFor(
  venue: { depositRuleType: 'PERCENT' | 'FIXED' | null; depositRuleValue: bigint | null },
  settings: { depositRuleType: 'PERCENT' | 'FIXED'; depositRuleValue: bigint },
): DepositRule {
  if (venue.depositRuleType !== null && venue.depositRuleValue !== null) {
    return { type: venue.depositRuleType, value: venue.depositRuleValue }
  }
  return { type: settings.depositRuleType, value: settings.depositRuleValue }
}

/**
 * Decisión 5 de V3: `FIXED` se topa al contratado vigente; con contratado 0 no hay anticipo y
 * ningún abono confirma automáticamente (`null`).
 */
export function minDeposit(rule: DepositRule, contractedNow: Cents): Cents | null {
  if (contractedNow <= 0n) return null
  if (rule.type === 'PERCENT') return applyBps(contractedNow, Number(rule.value))
  return rule.value < contractedNow ? rule.value : contractedNow
}

export type Indicators = {
  sinPagos: boolean
  conAnticipo: boolean
  anticipoInsuficiente: boolean
  apartadoVencidoConAbono: boolean
  /** V6a (decisión 5): HOLD vencido, cobrado 0 y dinero solo en revisión. */
  apartadoVencidoEnRevision: boolean
  liquidado: boolean
  conSaldoAFavor: boolean
  liquidacionVencida: boolean
  settleBy: LocalDate
}

export function indicators(p: {
  status: EventStatus
  holdExpiresAt: Date | null
  eventDate: LocalDate
  balance: Balance
  minDeposit: Cents | null
  settlementDaysBefore: number
  today: LocalDate
  now: Date
  inReview: Cents
}): Indicators {
  const { balance } = p
  const reached = p.minDeposit !== null && balance.collected >= p.minDeposit
  const settleBy = addLocalDays(p.eventDate, -p.settlementDaysBefore)
  return {
    sinPagos: balance.collected === 0n,
    conAnticipo: reached,
    // Decisión 10: también tras "confirmar sin anticipo"; el Detalle lo explica.
    anticipoInsuficiente: p.status === 'CONFIRMED' && p.minDeposit !== null && !reached,
    apartadoVencidoConAbono:
      p.status === 'HOLD' &&
      p.holdExpiresAt !== null &&
      p.now >= p.holdExpiresAt &&
      balance.collected > 0n,
    apartadoVencidoEnRevision:
      p.status === 'HOLD' &&
      p.holdExpiresAt !== null &&
      p.now >= p.holdExpiresAt &&
      p.inReview > 0n &&
      balance.collected === 0n,
    liquidado: balance.pending === 0n && balance.credit === 0n,
    conSaldoAFavor: balance.credit > 0n,
    liquidacionVencida:
      (p.status === 'HOLD' || p.status === 'CONFIRMED') &&
      balance.pending > 0n &&
      p.today > settleBy,
    settleBy,
  }
}

/**
 * D-14 con el criterio de V3 (decisión 2) y V6a (decisión 5): vencido, sin dinero neto recibido y
 * sin abonos en revisión. Un abono pendiente no cuenta como cobrado, pero tampoco se pierde la fecha.
 */
export function isExpirable(p: {
  status: EventStatus
  holdExpiresAt: Date | null
  collected: Cents
  inReview: Cents
  /** D-38: garantía en revisión o en custodia. Con dinero del cliente guardado no se libera. */
  guaranteeInPlay: boolean
  now: Date
}): boolean {
  return (
    p.status === 'HOLD' &&
    p.holdExpiresAt !== null &&
    p.now >= p.holdExpiresAt &&
    p.collected === 0n &&
    p.inReview === 0n &&
    !p.guaranteeInPlay
  )
}
