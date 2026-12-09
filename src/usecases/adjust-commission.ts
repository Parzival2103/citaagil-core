import { randomUUID } from 'node:crypto'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ForbiddenError, ValidationError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { manualAdj } from '@/modules/commissions/domain/entries'
import { adjustCommissionSchema, type AdjustCommissionInput } from '@/modules/commissions/schemas'
import { assertAdjustable } from '@/modules/commissions/domain/release'
import { commissionsService } from '@/modules/commissions/service'
import { lockEventInScope } from '@/modules/events/lock'
import { parseInput } from '@/modules/scheduling/schemas'

export async function adjustCommission(
  ctx: Ctx,
  eventId: string,
  raw: AdjustCommissionInput,
): Promise<{ entryId: string }> {
  const input = parseInput(adjustCommissionSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, 'commission.manage')

  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    assertArea(currentPlan().name, 'commissions')

    const event = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { sellerId: true, commissionRateBps: true, status: true },
    })

    const beneficiaryOk =
      input.beneficiaryUserId === event.sellerId ||
      (await tx.commissionEntry.findFirst({
        where: { eventId, beneficiaryUserId: input.beneficiaryUserId },
        select: { id: true },
      })) !== null
    if (!beneficiaryOk) {
      throw new ValidationError(
        'Elige a alguien que ya comisiona en este evento',
        'beneficiaryUserId',
      )
    }

    const { data } = await withIdempotency(
      tx,
      {
        scope: 'commission.adjust',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: {
          eventId,
          beneficiaryUserId: input.beneficiaryUserId,
          amount: raw.amount,
          reason: input.reason,
        },
      },
      async () => {
        // Dentro de la clave: repetir un ajuste hecho antes de cancelar devuelve su respuesta.
        assertAdjustable(event.status, input.amount)
        const sourceId = randomUUID()
        const draft = manualAdj({
          beneficiaryUserId: input.beneficiaryUserId,
          rateBps: event.commissionRateBps,
          amount: input.amount,
        })
        const { id } = await commissionsService.insert(tx, {
          ...draft,
          eventId,
          sourceType: 'MANUAL',
          sourceId,
          reason: input.reason,
        })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'commission.adjust',
          entity: 'Event',
          entityId: eventId,
          after: { entryId: id, beneficiaryUserId: input.beneficiaryUserId, amount: input.amount },
          reason: input.reason,
        })
        return { entryId: id }
      },
    )
    return data
  })
}
