import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { assertSettlement, settlementInstant } from '@/modules/guarantees/domain'
import { settleGuaranteeSchema, type SettleGuaranteeInput } from '@/modules/guarantees/schemas'
import { guaranteesService } from '@/modules/guarantees/service'
import { parseMoneyAt } from '@/modules/payments/schemas'
import { parseInput } from '@/modules/scheduling/schemas'
import { guaranteeHead, lockGuaranteeEvent } from './guarantee-access'

export type SettledGuarantee = { settlementId: string; eventId: string }

/**
 * Devolver o retener, en una sola operación. Sin exigir el área del plan (diseño §10): una
 * instalación que baja de plan no deja dinero del cliente atrapado.
 */
export async function settleGuarantee(
  ctx: Ctx,
  guaranteeId: string,
  raw: SettleGuaranteeInput,
): Promise<SettledGuarantee> {
  authorize(ctx, 'guarantee.manage')
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const input = parseInput(settleGuaranteeSchema, raw)
  const retained = parseMoneyAt(input.retained, 'retained')
  const request = {
    guaranteeId,
    retained,
    method: input.method ?? null,
    reason: input.reason || null,
    settledOn: input.settledOn ?? null,
  }
  const { eventId } = await guaranteeHead(guaranteeId)
  return withTx(async (tx) => {
    await lockGuaranteeEvent(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      { scope: 'guarantee.settle', key: input.idempotencyKey, actorId: actorId(ctx), request },
      async (): Promise<SettledGuarantee> => {
        const guarantee = await tx.damageGuarantee.findUniqueOrThrow({
          where: { id: guaranteeId },
          select: { amount: true, receivedAt: true },
        })
        const event = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: { status: true, timeZone: true },
        })
        // Si no se devuelve nada no hay método, aunque llegue uno.
        const method = retained === guarantee.amount ? null : request.method
        assertSettlement({
          amount: guarantee.amount,
          retained,
          method,
          reason: request.reason,
          eventStatus: event.status,
        })
        const settledAt = settlementInstant({
          date: request.settledOn,
          receivedAt: guarantee.receivedAt,
          timeZone: event.timeZone,
          now: new Date(),
        })
        const { settlementId } = await guaranteesService.settle(tx, {
          guaranteeId,
          retained,
          method,
          reason: request.reason,
          settledAt,
          byId: actor.id,
        })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'guarantee.settle',
          entity: 'Event',
          entityId: eventId,
          after: {
            guaranteeId,
            settlementId,
            retained,
            returned: guarantee.amount - retained,
            method,
            settledAt,
          },
          ...(request.reason ? { reason: request.reason } : {}),
        })
        return { settlementId, eventId }
      },
    )
    return data
  })
}
