import type { CommissionEntryKind, CommissionSourceType } from '@/generated/prisma/enums'

/** Etiquetas de la pantalla Comisiones (kind + sourceType). */
export function commissionEntryLabel(
  kind: CommissionEntryKind,
  sourceType: CommissionSourceType,
): string {
  if (kind === 'ACCRUAL') return 'Comisión generada'
  if (kind === 'REFUND_ADJ') return 'Ajuste por devolución'
  if (kind === 'MANUAL_ADJ') return 'Ajuste manual'
  if (kind === 'PAYOUT' && sourceType === 'COMMISSION_PAYMENT') return 'Pago'
  if (kind === 'REVERSAL' && sourceType === 'COMMISSION_PAYMENT_VOID') return 'Anulación de pago'
  if (kind === 'REVERSAL') return 'Anulación'
  if (kind === 'PAYOUT') return 'Pago'
  return kind
}
