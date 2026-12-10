import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { assertCanReceiveGuarantee } from '@/modules/guarantees/domain'
import { receiveGuaranteeSchema, type ReceiveGuaranteeInput } from '@/modules/guarantees/schemas'
import { guaranteesService } from '@/modules/guarantees/service'
import { resolveEffectiveDate } from '@/modules/payments/domain/movements'
import { initialStatus } from '@/modules/payments/domain/review'
import { toPaymentDraft } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { lockGuaranteeEvent } from './guarantee-access'
import { issueGuaranteeReceiptInTx } from './issue-document'

export type ReceivedGuarantee = { guaranteeId: string; pendingReview?: true }

/**
 * D-38: una garantía sola. Dinero en custodia: no cobra, no confirma, no genera comisión, no mueve
 * la etapa del cliente ni avisa. Transferencia y «depósito u otro» nacen en revisión.
 */
export async function receiveGuarantee(
  ctx: Ctx,
  eventId: string,
  raw: ReceiveGuaranteeInput,
): Promise<ReceivedGuarantee> {
  authorize(ctx, 'payment.register')
  assertArea(currentPlan().name, 'cobros')
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const input = parseInput(receiveGuaranteeSchema, raw)
  const draft = toPaymentDraft(input, { proofMessage: 'Adjunta el comprobante de la garantía' })
  return withTx(async (tx) => {
    await lockGuaranteeEvent(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'guarantee.register',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, ...draft },
      },
      async (): Promise<ReceivedGuarantee> => {
        const event = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: { status: true, holdExpiresAt: true, timeZone: true },
        })
        const now = new Date()
        assertCanReceiveGuarantee({
          status: event.status,
          holdExpired:
            event.status === 'HOLD' && event.holdExpiresAt !== null && event.holdExpiresAt <= now,
        })
        const receivedAt = resolveEffectiveDate({
          role: actor.role,
          date: draft.paidOn,
          timeZone: event.timeZone,
          now,
          pastSellerMessage: 'Solo un administrador registra garantías con fecha anterior',
        })
        const status = initialStatus(draft.method) === 'POSTED' ? 'HELD' : 'PENDING_REVIEW'
        const { id: guaranteeId } = await guaranteesService.insert(tx, {
          eventId,
          amount: draft.amount,
          method: draft.method,
          receivedAt,
          reference: draft.reference,
          note: draft.note,
          registeredById: actor.id,
          status,
          paymentId: null,
        })
        if (draft.proofId) {
          await paymentsService.attachProof(tx, {
            proofId: draft.proofId,
            guaranteeId,
            uploadedById: actor.id,
          })
        }
        await issueGuaranteeReceiptInTx(tx, ctx, {
          eventId,
          guaranteeId,
          reviewStatus: status === 'HELD' ? 'ACCEPTED' : 'PENDING',
        })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'guarantee.register',
          entity: 'Event',
          entityId: eventId,
          after: {
            guaranteeId,
            amount: draft.amount,
            method: draft.method,
            receivedAt,
            reference: draft.reference,
            status,
          },
        })
        return {
          guaranteeId,
          ...(status === 'PENDING_REVIEW' ? { pendingReview: true as const } : {}),
        }
      },
    )
    return data
  })
}
