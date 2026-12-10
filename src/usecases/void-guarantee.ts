import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { reasonedGuaranteeSchema, type ReasonedGuaranteeInput } from '@/modules/guarantees/schemas'
import { guaranteesService } from '@/modules/guarantees/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { guaranteeHead, lockGuaranteeEvent } from './guarantee-access'

export type VoidedGuarantee = { guaranteeId: string; eventId: string }

/** Captura equivocada: solo desde custodia. Sin área de plan, como devolver (diseño §10). */
export async function voidGuarantee(
  ctx: Ctx,
  guaranteeId: string,
  raw: ReasonedGuaranteeInput,
): Promise<VoidedGuarantee> {
  authorize(ctx, 'guarantee.manage')
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const input = parseInput(reasonedGuaranteeSchema, raw)
  const { eventId } = await guaranteeHead(guaranteeId)
  return withTx(async (tx) => {
    await lockGuaranteeEvent(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'guarantee.void',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { guaranteeId, reason: input.reason },
      },
      async (): Promise<VoidedGuarantee> => {
        const { voidId } = await guaranteesService.void(tx, {
          guaranteeId,
          reason: input.reason,
          byId: actor.id,
        })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'guarantee.void',
          entity: 'Event',
          entityId: eventId,
          before: { guaranteeId, status: 'HELD' },
          after: { guaranteeId, status: 'VOIDED', voidId },
          reason: input.reason,
        })
        return { guaranteeId, eventId }
      },
    )
    return data
  })
}
