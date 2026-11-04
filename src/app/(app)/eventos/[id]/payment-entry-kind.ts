import type { EventStatus } from '@/generated/prisma/enums'

export type PaymentEntryKind = 'register' | 'hold' | 'none'

/** Qué abre «Registrar abono» en Pagos. El servidor vuelve a validar al enviar. */
export function paymentEntryKind(p: {
  status: EventStatus
  paymentAllowed: boolean
  canHold: boolean
  canManage: boolean
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
}): PaymentEntryKind {
  if (p.paymentAllowed) return 'register'
  const unheld = p.status === 'DRAFT' || p.status === 'QUOTED' || p.status === 'EXPIRED'
  // §4.3: re-apartar con abono es de P/A.
  if (
    unheld &&
    p.canHold &&
    p.occupancyMode !== 'SHIFTS' &&
    (p.status !== 'EXPIRED' || p.canManage)
  ) {
    return 'hold'
  }
  return 'none'
}
