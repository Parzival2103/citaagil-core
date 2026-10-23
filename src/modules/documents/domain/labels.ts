import type { DocumentKind, EventStatus } from '@/generated/prisma/enums'

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  DRAFT: 'Borrador',
  QUOTED: 'Cotizado',
  HOLD: 'Apartado',
  CONFIRMED: 'Confirmado',
  EXPIRED: 'Vencido',
  CANCELLED: 'Cancelado',
  COMPLETED: 'Realizado',
}

/** T-5: una sola etiqueta por método; los snapshots ya emitidos conservan el texto con que se emitieron. */
export { PAYMENT_METHOD_LABEL as METHOD_LABEL } from '@/modules/payments/domain/labels'

export const DOCUMENT_TITLE: Record<DocumentKind, string> = {
  CONTRACT: 'Contrato',
  RECEIPT: 'Recibo',
  STATEMENT: 'Estado de cuenta',
}

/** D-27: estado de revisión del abono, distinto del estado técnico del PDF. */
export const REVIEW_STATUS_LABEL = {
  PENDING: 'Pendiente',
  ACCEPTED: 'Aceptado',
  REJECTED: 'Rechazado',
} as const

export type RenderStatusName = 'PENDING' | 'READY' | 'FAILED' | 'MISSING'

export function receiptStatusText(status: RenderStatusName): string | null {
  switch (status) {
    case 'PENDING':
      return 'Generando…'
    case 'READY':
      return null
    case 'FAILED':
      return 'No se pudo generar'
    case 'MISSING':
      return 'Se está regenerando'
  }
}
