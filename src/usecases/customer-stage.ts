import type { Tx } from '@/lib/db'

/**
 * D-13 (cambio aprobado por el usuario, 2026-11-15): la etapa del cliente sigue a sus abonos y a
 * sus cancelaciones. Se llama con la `tx` del caso de uso; el importador no pasa por aquí.
 */

/** Registrar un abono (cualquier método, también el que nace PENDING_REVIEW) deja al cliente en GANADO. */
export async function markCustomerWonInTx(tx: Tx, eventId: string): Promise<void> {
  const event = await tx.event.findUnique({ where: { id: eventId }, select: { customerId: true } })
  if (!event) return
  await tx.customer.updateMany({
    where: { id: event.customerId, pipelineStage: { not: 'GANADO' } },
    data: { pipelineStage: 'GANADO' },
  })
}

/**
 * Cancelar un evento deja al cliente en PERDIDO, salvo que conserve otro evento no cancelado con
 * al menos un abono que no esté RECHAZADO (en ese caso conserva su etapa).
 */
export async function markCustomerLostInTx(tx: Tx, eventId: string): Promise<void> {
  const event = await tx.event.findUnique({ where: { id: eventId }, select: { customerId: true } })
  if (!event) return
  const liveSale = await tx.event.count({
    where: {
      customerId: event.customerId,
      id: { not: eventId },
      status: { not: 'CANCELLED' },
      payments: { some: { status: { not: 'REJECTED' } } },
    },
  })
  if (liveSale > 0) return
  await tx.customer.updateMany({
    where: { id: event.customerId, pipelineStage: { not: 'PERDIDO' } },
    data: { pipelineStage: 'PERDIDO' },
  })
}
