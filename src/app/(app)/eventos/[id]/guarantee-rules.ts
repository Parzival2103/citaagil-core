import type { EventStatus } from '@/generated/prisma/enums'
import { formatMoney } from '@/lib/money'
import type { GuaranteeStateName } from '@/modules/guarantees/domain'
import type { ReceiptView } from './receipt-chip'

export type GuaranteeRowView = {
  id: string
  amount: string
  state: GuaranteeStateName
  retained: string
  returned: string
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  receivedOn: string
  registeredByName: string
  paymentId: string | null
  closed: { on: string; reason: string } | null
  settlement: { id: string; reason: string | null; on: string } | null
  proofKind: 'IMAGE' | 'PDF' | null
  receipt: ReceiptView | null
}

export type GuaranteeBlockView = {
  rows: GuaranteeRowView[]
  canReceive: boolean
  canManage: boolean
  eventStatus: EventStatus
  requireProof: boolean
  canBackdate: boolean
  today: string
}

export type GuaranteeAction = 'return' | 'retain' | 'void' | 'voidSettlement'

/** Sin garantías y sin poder recibir una, el bloque no se pinta. */
export function showGuaranteeBlock(view: Pick<GuaranteeBlockView, 'rows' | 'canReceive'>): boolean {
  return view.rows.length > 0 || view.canReceive
}

/** Qué se puede hacer con una garantía. El servidor vuelve a validar. */
export function guaranteeRowActions(
  row: Pick<GuaranteeRowView, 'state'>,
  p: { canManage: boolean; eventStatus: EventStatus },
): GuaranteeAction[] {
  if (!p.canManage) return []
  if (row.state === 'RETURNED' || row.state === 'RETAINED') return ['voidSettlement']
  if (row.state !== 'HELD') return []
  // En un evento cancelado o vencido se devuelve entera (regla 16).
  const retain = p.eventStatus !== 'CANCELLED' && p.eventStatus !== 'EXPIRED'
  return retain ? ['return', 'retain', 'void'] : ['return', 'void']
}

export function guaranteeStateLabel(
  row: Pick<GuaranteeRowView, 'state' | 'retained' | 'returned'>,
): string {
  switch (row.state) {
    case 'IN_REVIEW':
      return 'En revisión'
    case 'HELD':
      return 'En custodia'
    case 'RETURNED':
      return 'Devuelta'
    case 'RETAINED':
      return `Retenida ${formatMoney(BigInt(row.retained))} (devuelto ${formatMoney(BigInt(row.returned))})`
    case 'REJECTED':
      return 'Rechazada'
    case 'VOIDED':
      return 'Anulada'
  }
}

export const SEPARATE_VOID_NOTE =
  'El abono y la garantía se anulan por separado; el otro no cambia.'
