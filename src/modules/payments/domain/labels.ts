import type { PaymentMethodName, PaymentStatusName } from './review'

/** Decisión 3 de V6a: `OTHER` pasa de «Otro» a «Depósito u otro» en toda la interfaz y los documentos nuevos. */
export const PAYMENT_METHOD_LABEL: Record<PaymentMethodName, string> = {
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia',
  OTHER: 'Depósito u otro',
}

export const PAYMENT_STATUS_LABEL: Record<PaymentStatusName, string> = {
  PENDING_REVIEW: 'En revisión',
  POSTED: 'Registrado',
  REJECTED: 'Rechazado',
  REVERSED: 'Anulado',
}

/**
 * Cómo se presenta un abono en una lista que muestra su importe (ficha del cliente): solo `POSTED`
 * es dinero cobrado; el resto va tachado (`REJECTED`, `REVERSED`) o con la etiqueta de su estado
 * (`PENDING_REVIEW`), nunca como un importe ordinario.
 */
export function paymentStatusDisplay(status: PaymentStatusName): {
  struck: boolean
  label: string | null
} {
  return {
    struck: status === 'REJECTED' || status === 'REVERSED',
    label: status === 'POSTED' ? null : PAYMENT_STATUS_LABEL[status],
  }
}
