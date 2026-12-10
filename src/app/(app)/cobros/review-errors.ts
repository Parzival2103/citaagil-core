import type { ResultError } from '@/lib/result'

/**
 * Otra persona ya decidió este abono (o ya no está en revisión): la tarjeta quedó vieja. El
 * servidor responde `PAYMENT_ALREADY_REVIEWED` («Ya fue revisado por …»); la cola se vuelve a leer.
 */
export function isAlreadyReviewed(error: ResultError): boolean {
  return error.code === 'PAYMENT_ALREADY_REVIEWED' || error.code === 'GUARANTEE_ALREADY_REVIEWED'
}
