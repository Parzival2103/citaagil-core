import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { parseInput, reasonOnlySchema, type ReasonOnlyInput } from '@/modules/scheduling/schemas'

/** §3.2: `HOLD → HOLD` con nuevo vencimiento `now + Settings.holdHours`, con motivo. */
export async function extendHold(
  ctx: Ctx,
  eventId: string,
  raw: ReasonOnlyInput,
): Promise<{ holdExpiresAt: string }> {
  authorize(ctx, 'event.manage')
  const input = parseInput(reasonOnlySchema, raw)
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    assertStatus(locked, ['HOLD'])
    const before = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { holdExpiresAt: true },
    })
    const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
    const holdExpiresAt = new Date(Date.now() + settings.holdHours * 3_600_000)
    const updated = await tx.event.updateMany({
      where: { id: eventId, status: 'HOLD' },
      data: { holdExpiresAt },
    })
    if (updated.count !== 1) throw stateChanged()
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'event.extendHold',
      entity: 'Event',
      entityId: eventId,
      before: { holdExpiresAt: before.holdExpiresAt },
      after: { holdExpiresAt },
      reason: input.reason,
    })
    return { holdExpiresAt: holdExpiresAt.toISOString() }
  })
}
