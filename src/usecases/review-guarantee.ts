import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ForbiddenError, ValidationError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import {
  acceptGuaranteeSchema,
  reasonedGuaranteeSchema,
  type AcceptGuaranteeInput,
  type ReasonedGuaranteeInput,
} from '@/modules/guarantees/schemas'
import { guaranteesService } from '@/modules/guarantees/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { guaranteeHead, lockGuaranteeEvent } from './guarantee-access'
import { reissueGuaranteeReceiptInTx } from './issue-document'

export type ReviewedGuarantee = { guaranteeId: string; eventId: string }

export async function acceptGuarantee(
  ctx: Ctx,
  guaranteeId: string,
  raw: AcceptGuaranteeInput,
): Promise<ReviewedGuarantee> {
  const input = parseInput(acceptGuaranteeSchema, raw)
  return review(ctx, guaranteeId, {
    decision: 'ACCEPTED',
    key: input.idempotencyKey,
    reason: null,
  })
}

export async function rejectGuarantee(
  ctx: Ctx,
  guaranteeId: string,
  raw: ReasonedGuaranteeInput,
): Promise<ReviewedGuarantee> {
  const input = parseInput(reasonedGuaranteeSchema, raw)
  return review(ctx, guaranteeId, {
    decision: 'REJECTED',
    key: input.idempotencyKey,
    reason: input.reason,
  })
}

/**
 * Revisión de una garantía sola. Se permite en cualquier estado del evento, Cancelado incluido: el
 * dinero llegó y hay que devolverlo. La que entró con un abono se revisa con él.
 */
async function review(
  ctx: Ctx,
  guaranteeId: string,
  p: { decision: 'ACCEPTED' | 'REJECTED'; key: string; reason: string | null },
): Promise<ReviewedGuarantee> {
  authorize(ctx, 'payment.review')
  assertArea(currentPlan().name, 'cobros')
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const { eventId, paymentId } = await guaranteeHead(guaranteeId)
  const accepted = p.decision === 'ACCEPTED'
  const scope = accepted ? 'guarantee.accept' : 'guarantee.reject'
  return withTx(async (tx) => {
    await lockGuaranteeEvent(tx, ctx, eventId)
    if (paymentId) throw new ValidationError('Esta garantía se revisa junto con su abono')
    const { data } = await withIdempotency(
      tx,
      {
        scope,
        key: p.key,
        actorId: actorId(ctx),
        request: accepted ? { guaranteeId } : { guaranteeId, reason: p.reason },
      },
      async (): Promise<ReviewedGuarantee> => {
        const { reviewId } = await guaranteesService.review(tx, {
          guaranteeId,
          decision: p.decision,
          reason: p.reason,
          byId: actor.id,
        })
        await reissueGuaranteeReceiptInTx(tx, ctx, {
          eventId,
          guaranteeId,
          reviewStatus: p.decision,
        })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: scope,
          entity: 'Event',
          entityId: eventId,
          before: { guaranteeId, status: 'PENDING_REVIEW' },
          after: { guaranteeId, status: accepted ? 'HELD' : 'REJECTED', reviewId },
          ...(p.reason ? { reason: p.reason } : {}),
        })
        return { guaranteeId, eventId }
      },
    )
    return data
  })
}
