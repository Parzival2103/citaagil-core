import type { GuaranteeStatus } from '@/generated/prisma/enums'
import type { Tx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import type { PaymentMethodName } from '@/modules/payments/domain/review'
import { IN_PLAY } from './queries'

const notHeld = () => new ConflictError('GUARANTEE_NOT_HELD', 'La garantía ya no está en custodia')
const settled = () =>
  new ConflictError('GUARANTEE_SETTLED', 'Esta garantía ya se devolvió o retuvo')

/** Único escritor de las cinco tablas de garantía. Siempre con la `tx` del caso de uso (§5.4). */
export const guaranteesService = {
  /** El candado del evento serializa; el índice único parcial es la última defensa. */
  async insert(
    tx: Tx,
    p: {
      eventId: string
      amount: Cents
      method: PaymentMethodName
      receivedAt: Date
      reference: string | null
      note: string | null
      registeredById: string
      status: 'PENDING_REVIEW' | 'HELD'
      paymentId: string | null
    },
  ): Promise<{ id: string }> {
    // Una ya resuelta sigue en HELD: también cuenta (un solo ciclo por evento).
    const live = await tx.damageGuarantee.count({
      where: { eventId: p.eventId, status: { in: ['PENDING_REVIEW', 'HELD'] } },
    })
    if (live > 0) throw new ConflictError('GUARANTEE_EXISTS', 'Este evento ya tiene una garantía')
    return tx.damageGuarantee.create({ data: p, select: { id: true } })
  },

  async review(
    tx: Tx,
    p: {
      guaranteeId: string
      decision: 'ACCEPTED' | 'REJECTED'
      reason: string | null
      byId: string
    },
  ): Promise<{ reviewId: string }> {
    const updated = await tx.damageGuarantee.updateMany({
      where: { id: p.guaranteeId, status: 'PENDING_REVIEW' },
      data: { status: p.decision === 'ACCEPTED' ? 'HELD' : 'REJECTED' },
    })
    if (updated.count !== 1) {
      const done = await tx.damageGuaranteeReview.findUnique({
        where: { guaranteeId: p.guaranteeId },
        select: { by: { select: { name: true } } },
      })
      throw new ConflictError(
        'GUARANTEE_ALREADY_REVIEWED',
        done ? `Ya fue revisado por ${done.by.name}` : 'Esta garantía ya no está en revisión',
      )
    }
    const review = await tx.damageGuaranteeReview.create({
      data: { guaranteeId: p.guaranteeId, decision: p.decision, reason: p.reason, byId: p.byId },
      select: { id: true },
    })
    return { reviewId: review.id }
  },

  /** I-03: la anulación es un hecho nuevo; solo desde custodia y sin resolución vigente. */
  async void(
    tx: Tx,
    p: { guaranteeId: string; reason: string; byId: string },
  ): Promise<{ voidId: string }> {
    const posted = await tx.damageGuaranteeSettlement.count({
      where: { guaranteeId: p.guaranteeId, status: 'POSTED' },
    })
    if (posted > 0) throw settled()
    const updated = await tx.damageGuarantee.updateMany({
      where: { id: p.guaranteeId, status: 'HELD' },
      data: { status: 'VOIDED' },
    })
    if (updated.count !== 1) throw notHeld()
    const v = await tx.damageGuaranteeVoid.create({
      data: { guaranteeId: p.guaranteeId, reason: p.reason, byId: p.byId },
      select: { id: true },
    })
    return { voidId: v.id }
  },

  async settle(
    tx: Tx,
    p: {
      guaranteeId: string
      retained: Cents
      method: PaymentMethodName | null
      reason: string | null
      settledAt: Date
      byId: string
    },
  ): Promise<{ settlementId: string }> {
    const g = await tx.damageGuarantee.findUniqueOrThrow({
      where: { id: p.guaranteeId },
      select: { status: true, settlements: { where: { status: 'POSTED' }, select: { id: true } } },
    })
    if (g.status !== 'HELD') throw notHeld()
    if (g.settlements.length > 0) throw settled()
    const s = await tx.damageGuaranteeSettlement.create({
      data: {
        guaranteeId: p.guaranteeId,
        retainedAmount: p.retained,
        method: p.method,
        reason: p.reason,
        settledAt: p.settledAt,
        byId: p.byId,
      },
      select: { id: true },
    })
    return { settlementId: s.id }
  },

  async voidSettlement(
    tx: Tx,
    p: { settlementId: string; reason: string; byId: string },
  ): Promise<{ voidId: string }> {
    const updated = await tx.damageGuaranteeSettlement.updateMany({
      where: { id: p.settlementId, status: 'POSTED' },
      data: { status: 'VOIDED' },
    })
    if (updated.count !== 1)
      throw new ConflictError('SETTLEMENT_VOIDED', 'Esta resolución ya está anulada')
    const v = await tx.damageGuaranteeSettlementVoid.create({
      data: { settlementId: p.settlementId, reason: p.reason, byId: p.byId },
      select: { id: true },
    })
    return { voidId: v.id }
  },

  /** La garantía que entró junto con un abono, si la hubo. */
  linkedTo(
    tx: Tx,
    paymentId: string,
  ): Promise<{ id: string; amount: Cents; status: GuaranteeStatus } | null> {
    return tx.damageGuarantee.findUnique({
      where: { paymentId },
      select: { id: true, amount: true, status: true },
    })
  },

  /** Regla 21: en revisión, o en custodia sin resolver. Impide que el apartado venza. */
  async inPlayFor(tx: Tx, eventId: string): Promise<boolean> {
    const n = await tx.damageGuarantee.count({ where: { eventId, ...IN_PLAY } })
    return n > 0
  },
}
