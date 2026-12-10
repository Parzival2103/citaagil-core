import type { PrismaClient } from '@/generated/prisma/client'
import type { Tx } from '@/lib/db'
import { ConflictError, ValidationError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import type { PaymentStatusName } from './domain/review'
import type { PaymentDraft } from './schemas'

/** Único escritor de `payments`, `payment_reversals` y `refunds`. Siempre con la `tx` del caso de uso (§5.4). */
export const paymentsService = {
  insert(
    tx: Tx,
    p: {
      eventId: string
      draft: PaymentDraft
      paidAt: Date
      registeredById: string
      status: PaymentStatusName
    },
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
        status: p.status,
      },
      select: { id: true },
    })
  },

  /** V6a: comprobante en espera (todavía sin abono). El archivo ya está en disco. */
  stageProof(
    db: PrismaClient | Tx,
    p: {
      id: string
      kind: 'IMAGE' | 'PDF'
      path: string
      contentHash: string
      bytes: number
      uploadedById: string
    },
  ): Promise<{ id: string }> {
    return db.paymentProof.create({ data: p, select: { id: true } })
  },

  /** Decisión 11: se adjunta una sola vez y solo si lo subió quien registra el abono. */
  async attachProof(
    tx: Tx,
    p: { proofId: string; uploadedById: string } & (
      { paymentId: string } | { guaranteeId: string }
    ),
  ): Promise<void> {
    const updated = await tx.paymentProof.updateMany({
      where: { id: p.proofId, paymentId: null, guaranteeId: null, uploadedById: p.uploadedById },
      data: {
        ...('paymentId' in p ? { paymentId: p.paymentId } : { guaranteeId: p.guaranteeId }),
        attachedAt: new Date(),
      },
    })
    if (updated.count !== 1) {
      throw new ValidationError('El comprobante ya no está disponible. Súbelo de nuevo', 'proofId')
    }
  },

  /** §3.4: pagos POSTED − devoluciones POSTED del evento. Bajo el candado del evento. */
  async collectedFor(tx: Tx, eventId: string): Promise<Cents> {
    const [paid, returned] = await Promise.all([
      tx.payment.aggregate({ where: { eventId, status: 'POSTED' }, _sum: { amount: true } }),
      tx.refund.aggregate({ where: { eventId, status: 'POSTED' }, _sum: { amount: true } }),
    ])
    return (paid._sum.amount ?? 0n) - (returned._sum.amount ?? 0n)
  },

  /** V6a (decisión 5): dinero en abonos `PENDING_REVIEW` del evento. Bajo el candado del evento. */
  async inReviewFor(tx: Tx, eventId: string): Promise<Cents> {
    const r = await tx.payment.aggregate({
      where: { eventId, status: 'PENDING_REVIEW' },
      _sum: { amount: true },
    })
    return r._sum.amount ?? 0n
  },

  async refundedFor(tx: Tx, paymentId: string): Promise<Cents> {
    const r = await tx.refund.aggregate({
      where: { paymentId, status: 'POSTED' },
      _sum: { amount: true },
    })
    return r._sum.amount ?? 0n
  },

  insertRefund(
    tx: Tx,
    p: {
      paymentId: string
      eventId: string
      amount: Cents
      method: 'CASH' | 'TRANSFER' | 'OTHER'
      refundedAt: Date
      reason: string
      byId: string
    },
  ): Promise<{ id: string }> {
    return tx.refund.create({ data: p, select: { id: true } })
  },

  /** Orígenes de los REFUND_ADJ de un pago: sus devoluciones y las anulaciones de esas devoluciones. */
  async refundAdjSources(tx: Tx, paymentId: string): Promise<string[]> {
    const refunds = await tx.refund.findMany({
      where: { paymentId },
      select: { id: true, void: { select: { id: true } } },
    })
    return refunds.flatMap((r) => (r.void ? [r.id, r.void.id] : [r.id]))
  },

  /** I-03: la anulación de una devolución es un hecho nuevo; la devolución solo cambia de estado. */
  async voidRefund(
    tx: Tx,
    p: { refundId: string; reason: string; byId: string },
  ): Promise<{ voidId: string }> {
    const updated = await tx.refund.updateMany({
      where: { id: p.refundId, status: 'POSTED' },
      data: { status: 'VOIDED' },
    })
    if (updated.count !== 1)
      throw new ConflictError('REFUND_VOIDED', 'Esta devolución ya está anulada')
    const v = await tx.refundVoid.create({
      data: { refundId: p.refundId, reason: p.reason, byId: p.byId },
      select: { id: true },
    })
    return { voidId: v.id }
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

  /**
   * V6a / I-03: la decisión es un hecho nuevo (`PaymentReview`); el abono solo cambia de estado, y
   * solo desde `PENDING_REVIEW`. Si ya no está pendiente dice quién lo revisó.
   */
  async review(
    tx: Tx,
    p: {
      paymentId: string
      decision: 'ACCEPTED' | 'REJECTED'
      reason: string | null
      byId: string
    },
  ): Promise<{ reviewId: string }> {
    const updated = await tx.payment.updateMany({
      where: { id: p.paymentId, status: 'PENDING_REVIEW' },
      data: { status: p.decision === 'ACCEPTED' ? 'POSTED' : 'REJECTED' },
    })
    if (updated.count !== 1) {
      const done = await tx.paymentReview.findUnique({
        where: { paymentId: p.paymentId },
        select: { by: { select: { name: true } } },
      })
      throw new ConflictError(
        'PAYMENT_ALREADY_REVIEWED',
        done ? `Ya fue revisado por ${done.by.name}` : 'Este abono ya no está en revisión',
      )
    }
    const review = await tx.paymentReview.create({
      data: { paymentId: p.paymentId, decision: p.decision, reason: p.reason, byId: p.byId },
      select: { id: true },
    })
    return { reviewId: review.id }
  },
}
