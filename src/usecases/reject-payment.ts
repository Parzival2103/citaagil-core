import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { lockEventInScope } from '@/modules/events/lock'
import { rejectPaymentSchema, type RejectPaymentInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { reissueReceiptInTx } from './issue-document'
import { reviewLinkedGuaranteeInTx } from './review-linked-guarantee'

export type RejectPaymentResult = { paymentId: string; eventId: string }

/**
 * D-27 / decisión 7 de V6a: rechazar no tiene efecto contable (sin asiento de comisión ni cambio de
 * saldo ni de estado del evento). Guarda el motivo, que es interno y no va en el recibo «Rechazado».
 */
export async function rejectPayment(
  ctx: Ctx,
  paymentId: string,
  raw: RejectPaymentInput,
): Promise<RejectPaymentResult> {
  authorize(ctx, 'payment.review')
  assertArea(currentPlan().name, 'cobros')
  const input = parseInput(rejectPaymentSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const head = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: { eventId: true },
  })
  if (!head) throw new NotFoundError('Pago')
  const eventId = head.eventId
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'payment.reject',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { paymentId, reason: input.reason },
      },
      async (): Promise<RejectPaymentResult> => {
        const { reviewId } = await paymentsService.review(tx, {
          paymentId,
          decision: 'REJECTED',
          reason: input.reason,
          byId: actor.id,
        })
        await reviewLinkedGuaranteeInTx(tx, ctx, {
          eventId,
          paymentId,
          decision: 'REJECTED',
          reason: input.reason,
        })
        await reissueReceiptInTx(tx, ctx, { eventId, paymentId, reviewStatus: 'REJECTED' })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'payment.reject',
          entity: 'Event',
          entityId: eventId,
          before: { paymentId, status: 'PENDING_REVIEW' },
          after: { paymentId, status: 'REJECTED', reviewId },
          reason: input.reason,
        })
        return { paymentId, eventId }
      },
    )
    return data
  })
}
