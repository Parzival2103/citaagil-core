import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { parseInput, reasonOnlySchema, type ReasonOnlyInput } from '@/modules/scheduling/schemas'
import { autoIssueContractInTx } from './issue-document'

/** §3.2: P/A confirman un apartado sin anticipo, con motivo. La ocupación no cambia. */
export async function confirmWithoutDeposit(
  ctx: Ctx,
  eventId: string,
  raw: ReasonOnlyInput,
): Promise<void> {
  authorize(ctx, 'event.manage')
  const input = parseInput(reasonOnlySchema, raw)
  await withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    assertStatus(locked, ['HOLD'])
    const before = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { holdExpiresAt: true },
    })
    const updated = await tx.event.updateMany({
      where: { id: eventId, status: 'HOLD' },
      data: { status: 'CONFIRMED', holdExpiresAt: null },
    })
    if (updated.count !== 1) throw stateChanged()
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'event.confirmWithoutDeposit',
      entity: 'Event',
      entityId: eventId,
      before: { status: 'HOLD', holdExpiresAt: before.holdExpiresAt },
      after: { status: 'CONFIRMED' },
      reason: input.reason,
    })
    // §3.2 / O-02: confirmar por excepción también solicita el contrato.
    await autoIssueContractInTx(tx, ctx, eventId)
  })
}
