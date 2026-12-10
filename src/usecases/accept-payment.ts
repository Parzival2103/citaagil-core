import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { lockEventInScope } from '@/modules/events/lock'
import { balanceOf, contracted } from '@/modules/payments/domain/balance'
import { assertCanRegisterPayment } from '@/modules/payments/domain/movements'
import { holdExpiredForReview } from '@/modules/payments/domain/review'
import { acceptPaymentSchema, type AcceptPaymentInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { autoIssueContractInTx, reissueReceiptInTx } from './issue-document'
import { EVENT_FOR_PAYMENT, settlePaymentInTx } from './post-payment'
import { reviewLinkedGuaranteeInTx } from './review-linked-guarantee'
import { notifyPaymentPostedInTx } from './system-notify'

export type AcceptPaymentResult = { paymentId: string; eventId: string; confirmed: boolean }

/**
 * D-27 / decisión 6 de V6a: aceptar cuenta el abono con la misma regla que registrarlo en efectivo
 * (estado del evento según §3.4, confirmación por anticipo, ACCRUAL con la base de este momento) y
 * emite el recibo «Aceptado». `event_id` de un pago es inmutable (trigger I-03), así que leerlo antes
 * del candado es seguro. Todo o nada, bajo el candado del evento y con idempotencia.
 */
export async function acceptPayment(
  ctx: Ctx,
  paymentId: string,
  raw: AcceptPaymentInput,
): Promise<AcceptPaymentResult> {
  authorize(ctx, 'payment.review')
  assertArea(currentPlan().name, 'cobros')
  const input = parseInput(acceptPaymentSchema, raw)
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
        scope: 'payment.accept',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { paymentId },
      },
      async (): Promise<AcceptPaymentResult> => {
        const payment = await tx.payment.findUniqueOrThrow({
          where: { id: paymentId },
          select: { amount: true, status: true, recordedAt: true },
        })
        const event = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: EVENT_FOR_PAYMENT,
        })
        const now = new Date()
        const contractedNow = contracted(event.lines)
        const collectedBefore = await paymentsService.collectedFor(tx, eventId)
        const before = balanceOf({
          status: event.status,
          cancellationChargeAmount: event.cancellationChargeAmount,
          contracted: contractedNow,
          collected: collectedBefore,
        })
        // T-2: vencido solo por esperar la revisión cuenta como vigente si el abono se registró antes.
        const holdExpired =
          event.status === 'HOLD' &&
          holdExpiredForReview({
            holdExpiresAt: event.holdExpiresAt,
            now,
            recordedAt: payment.recordedAt,
          })
        // Si el abono ya no está pendiente, `review` responde «ya fue revisado» con quién lo hizo.
        if (payment.status === 'PENDING_REVIEW') {
          assertCanRegisterPayment({
            role: actor.role,
            status: event.status,
            holdExpired,
            amount: payment.amount,
            pending: before.pending,
          })
        }
        const { reviewId } = await paymentsService.review(tx, {
          paymentId,
          decision: 'ACCEPTED',
          reason: null,
          byId: actor.id,
        })
        // La garantía que entró con el abono corre su misma suerte, antes de reemitir el recibo.
        await reviewLinkedGuaranteeInTx(tx, ctx, {
          eventId,
          paymentId,
          decision: 'ACCEPTED',
          reason: null,
        })
        const confirmed = await settlePaymentInTx(tx, ctx, {
          eventId,
          paymentId,
          amount: payment.amount,
          collectedBefore,
          contractedNow,
          event,
          confirmable: !holdExpired,
        })
        await notifyPaymentPostedInTx(tx, ctx, { eventId, paymentId, confirmed })
        await reissueReceiptInTx(tx, ctx, { eventId, paymentId, reviewStatus: 'ACCEPTED' })
        if (confirmed) await autoIssueContractInTx(tx, ctx, eventId)
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'payment.accept',
          entity: 'Event',
          entityId: eventId,
          before: { paymentId, status: 'PENDING_REVIEW' },
          after: { paymentId, status: 'POSTED', reviewId, confirmed },
        })
        return { paymentId, eventId, confirmed }
      },
    )
    return data
  })
}
