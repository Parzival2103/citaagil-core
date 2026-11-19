import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ValidationError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { formatMoney, parseMoney } from '@/lib/money'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { cancelEventSchema, parseInput, type CancelEventInput } from '@/modules/scheduling/schemas'
import { schedulingService } from '@/modules/scheduling/service'
import { markCustomerLostInTx } from './customer-stage'
import { notifyEventChangedInTx } from './system-notify'

export type CancelEventResult = { eventId: string; cancellationChargeAmount: string }

const CANCELLABLE = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED'] as const

function parseCharge(text: string | undefined): bigint {
  if (!text) return 0n
  try {
    return parseMoney(text)
  } catch (e) {
    if (e instanceof ValidationError) throw new ValidationError(e.message, 'cancellationCharge')
    throw e
  }
}

/**
 * §3.2 + D-16. Único camino para cancelar desde V2 (sustituye a `eventsService.cancel` de V1):
 * en cualquiera de los cuatro estados vivos borra la ocupación si existe, para no dejar la fecha
 * ocupada por un evento cancelado.
 */
export async function cancelEvent(
  ctx: Ctx,
  eventId: string,
  raw: CancelEventInput,
): Promise<CancelEventResult> {
  authorize(ctx, 'event.manage')
  const input = parseInput(cancelEventSchema, raw)
  const charge = parseCharge(input.cancellationCharge)
  return withTx(async (tx) => {
    // §5.5: candado y alcance antes de la idempotencia (la repetición se re-autoriza).
    const locked = await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.cancel',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, reason: input.reason, cancellationCharge: charge },
      },
      async (): Promise<CancelEventResult> => {
        assertStatus(locked, CANCELLABLE)
        const sum = await tx.eventLine.aggregate({
          where: { eventId, removedAt: null },
          _sum: { amount: true },
        })
        const contracted = sum._sum.amount ?? 0n
        const cap = contracted > 0n ? contracted : 0n
        if (charge > cap) {
          throw new ValidationError(
            `El cargo no puede exceder lo contratado (${formatMoney(cap)})`,
            'cancellationCharge',
          )
        }
        const removed = await schedulingService.deleteEventOccupancy(tx, eventId)
        const updated = await tx.event.updateMany({
          where: { id: eventId, status: locked.status },
          data: {
            status: 'CANCELLED',
            cancelledAt: new Date(),
            cancelReason: input.reason,
            cancellationChargeAmount: charge,
          },
        })
        if (updated.count !== 1) throw stateChanged()
        await markCustomerLostInTx(tx, eventId)
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'event.cancel',
          entity: 'Event',
          entityId: eventId,
          before: { status: locked.status, occupancyRemoved: removed > 0 },
          after: { status: 'CANCELLED', cancellationChargeAmount: charge },
          reason: input.reason,
        })
        await notifyEventChangedInTx(tx, ctx, eventId, [{ field: 'cancelled' }])
        return { eventId, cancellationChargeAmount: charge.toString() }
      },
    )
    return data
  })
}
