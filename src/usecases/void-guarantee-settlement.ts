import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { reasonedGuaranteeSchema, type ReasonedGuaranteeInput } from '@/modules/guarantees/schemas'
import { guaranteesService } from '@/modules/guarantees/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { lockGuaranteeEvent } from './guarantee-access'

export type VoidedSettlement = { settlementId: string; eventId: string }

/** El dinero no salió o se capturó mal: la garantía vuelve a custodia y se resuelve de nuevo. */
export async function voidGuaranteeSettlement(
  ctx: Ctx,
  settlementId: string,
  raw: ReasonedGuaranteeInput,
): Promise<VoidedSettlement> {
  authorize(ctx, 'guarantee.manage')
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const input = parseInput(reasonedGuaranteeSchema, raw)
  const head = await prisma.damageGuaranteeSettlement.findUnique({
    where: { id: settlementId },
    select: { guaranteeId: true, guarantee: { select: { eventId: true } } },
  })
  if (!head) throw new NotFoundError('Resolución')
  const { eventId } = head.guarantee
  return withTx(async (tx) => {
    await lockGuaranteeEvent(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'guarantee.settlement.void',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { settlementId, reason: input.reason },
      },
      async (): Promise<VoidedSettlement> => {
        const { voidId } = await guaranteesService.voidSettlement(tx, {
          settlementId,
          reason: input.reason,
          byId: actor.id,
        })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'guarantee.settlement.void',
          entity: 'Event',
          entityId: eventId,
          before: { guaranteeId: head.guaranteeId, settlementId, status: 'POSTED' },
          after: { guaranteeId: head.guaranteeId, settlementId, status: 'VOIDED', voidId },
          reason: input.reason,
        })
        return { settlementId, eventId }
      },
    )
    return data
  })
}
