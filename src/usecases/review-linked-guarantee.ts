import { actorId, actorLabel, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { guaranteesService } from '@/modules/guarantees/service'

/** CA-31 c: abono y garantía que entraron juntos se aceptan o rechazan juntos. Misma `tx`. */
export async function reviewLinkedGuaranteeInTx(
  tx: Tx,
  ctx: Ctx,
  p: {
    eventId: string
    paymentId: string
    decision: 'ACCEPTED' | 'REJECTED'
    reason: string | null
  },
): Promise<void> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const linked = await guaranteesService.linkedTo(tx, p.paymentId)
  if (linked?.status !== 'PENDING_REVIEW') return
  const guaranteeId = linked.id
  const { reviewId } = await guaranteesService.review(tx, {
    guaranteeId,
    decision: p.decision,
    reason: p.reason,
    byId: ctx.actor.id,
  })
  const accepted = p.decision === 'ACCEPTED'
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: accepted ? 'guarantee.accept' : 'guarantee.reject',
    entity: 'Event',
    entityId: p.eventId,
    before: { guaranteeId, status: 'PENDING_REVIEW' },
    after: { guaranteeId, status: accepted ? 'HELD' : 'REJECTED', reviewId },
    ...(p.reason ? { reason: p.reason } : {}),
  })
}
