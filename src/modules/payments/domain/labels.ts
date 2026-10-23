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
