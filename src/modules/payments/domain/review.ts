export type PaymentMethodName = 'CASH' | 'TRANSFER' | 'OTHER'
export type PaymentStatusName = 'PENDING_REVIEW' | 'POSTED' | 'REJECTED' | 'REVERSED'
/** La palabra que muestra el recibo (D-27); distinta del estado técnico del PDF. */
export type ReviewStatusName = 'PENDING' | 'ACCEPTED' | 'REJECTED'

/** Decisión 3 de V6a: el «depósito» de D-27 es el depósito bancario, que cae en `OTHER`. */
export function requiresProof(method: PaymentMethodName): boolean {
  return method !== 'CASH'
}

export function initialStatus(method: PaymentMethodName): PaymentStatusName {
  return requiresProof(method) ? 'PENDING_REVIEW' : 'POSTED'
}

export function reviewStatusOf(status: PaymentStatusName): ReviewStatusName {
  if (status === 'PENDING_REVIEW') return 'PENDING'
  if (status === 'REJECTED') return 'REJECTED'
  return 'ACCEPTED'
}

const TRANSITIONS: Record<PaymentStatusName, readonly PaymentStatusName[]> = {
  PENDING_REVIEW: ['POSTED', 'REJECTED'],
  POSTED: ['REVERSED'],
  REJECTED: [],
  REVERSED: [],
}

/** I-03 en código; el trigger `payments_guard` lo impone en la base. */
export function canTransition(from: PaymentStatusName, to: PaymentStatusName): boolean {
  return TRANSITIONS[from].includes(to)
}

/**
 * Decisión 6 bis de V6a: un abono en revisión impide que el apartado expire, así que al revisarlo
 * el apartado puede estar vencido solo por esperar. Si el abono se registró antes del vencimiento,
 * el apartado se trata como vigente (confirma por anticipo). `recordedAt >= holdExpiresAt` solo
 * ocurre con «Extender y abonar», que ya movió el vencimiento: ahí rige §3.4 sin excepción.
 */
export function holdExpiredForReview(p: {
  holdExpiresAt: Date | null
  now: Date
  recordedAt: Date
}): boolean {
  if (p.holdExpiresAt === null || p.now < p.holdExpiresAt) return false
  return p.recordedAt >= p.holdExpiresAt
}
