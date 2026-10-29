import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { inverseOf } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { lockEventInScope } from '@/modules/events/lock'
import { assertCanRefund } from '@/modules/payments/domain/movements'
import { voidRefundSchema, type VoidRefundInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'

/** §3.4 / §5.6: anular una devolución (P/A, motivo) restaura el cobrado y crea el inverso exacto del ajuste. */
export async function voidRefund(
  ctx: Ctx,
  refundId: string,
  raw: VoidRefundInput,
): Promise<{ refundId: string; eventId: string }> {
  authorize(ctx, 'refund.manage')
  assertArea(currentPlan().name, 'cobros')
  const input = parseInput(voidRefundSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const byId = ctx.actor.id
  const head = await prisma.refund.findUnique({
    where: { id: refundId },
    select: { eventId: true },
  })
  if (!head) throw new NotFoundError('Devolución')
  const eventId = head.eventId
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'refund.void',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { refundId, reason: input.reason },
      },
      async () => {
        const event = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: { status: true },
        })
        assertCanRefund(event.status)
        const { voidId } = await paymentsService.voidRefund(tx, {
          refundId,
          reason: input.reason,
          byId,
        })
        const adj = await commissionsService.findBySource(tx, 'REFUND', refundId, 'REFUND_ADJ')
        if (adj) {
          await commissionsService.insert(tx, {
            ...inverseOf({
              kind: 'REFUND_ADJ',
              beneficiaryUserId: adj.beneficiaryUserId,
              rateBps: adj.rateBps,
              amount: adj.amount,
              baseAmount: adj.baseAmount,
            }),
            eventId,
            sourceType: 'REFUND_VOID',
            sourceId: voidId,
          })
        }
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'refund.void',
          entity: 'Event',
          entityId: eventId,
          after: { refundId, voidId, status: 'VOIDED' },
          reason: input.reason,
        })
        return { refundId, eventId }
      },
    )
    return data
  })
}
