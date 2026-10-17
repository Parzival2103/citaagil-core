import type { Tx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import type { PaymentDraft } from './schemas'

/** Único escritor de `payments` y `payment_reversals`. Siempre con la `tx` del caso de uso (§5.4). */
export const paymentsService = {
  insert(
    tx: Tx,
    p: { eventId: string; draft: PaymentDraft; paidAt: Date; registeredById: string },
  ): Promise<{ id: string }> {
    return tx.payment.create({
      data: {
        eventId: p.eventId,
        amount: p.draft.amount,
        method: p.draft.method,
        paidAt: p.paidAt,
        reference: p.draft.reference,
        note: p.draft.note,
        registeredById: p.registeredById,
      },
      select: { id: true },
    })
  },

  /** Cobrado del evento (V3a: pagos POSTED; V3b resta devoluciones). Bajo el candado del evento. */
  async collectedFor(tx: Tx, eventId: string): Promise<Cents> {
    const r = await tx.payment.aggregate({
      where: { eventId, status: 'POSTED' },
      _sum: { amount: true },
    })
    return r._sum.amount ?? 0n
  },

  /** I-03: la anulación es un hecho nuevo; el pago solo cambia de estado. */
  async reverse(
    tx: Tx,
    p: { paymentId: string; reason: string; byId: string },
  ): Promise<{ reversalId: string }> {
    const updated = await tx.payment.updateMany({
      where: { id: p.paymentId, status: 'POSTED' },
      data: { status: 'REVERSED' },
    })
    if (updated.count !== 1)
      throw new ConflictError('PAYMENT_REVERSED', 'Este abono ya está anulado')
    const reversal = await tx.paymentReversal.create({
      data: { paymentId: p.paymentId, reason: p.reason, byId: p.byId },
      select: { id: true },
    })
    return { reversalId: reversal.id }
  },
}
