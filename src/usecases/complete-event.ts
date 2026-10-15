import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { schedulingService } from '@/modules/scheduling/service'

/**
 * §3.2: `CONFIRMED → COMPLETED` cuando ya pasó `upper(period)` (fin + buffer posterior). Igual para
 * el cron `events.complete` y para "Marcar realizado" de P/A. La ocupación se conserva (D-17).
 */
export async function completeEvent(ctx: Ctx, eventId: string): Promise<{ completedAt: string }> {
  authorize(ctx, ctx.actor.kind === 'system' ? 'system.completeEvent' : 'event.manage')
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    assertStatus(locked, ['CONFIRMED'])
    const end = await schedulingService.occupancyEndOf(tx, eventId)
    if (!end) throw new Error(`I-02: el evento confirmado ${eventId} no tiene ocupación`)
    const now = new Date()
    if (now < end) {
      throw new ValidationError(
        'El evento todavía no termina; podrás marcarlo como realizado después del cierre',
      )
    }
    const updated = await tx.event.updateMany({
      where: { id: eventId, status: 'CONFIRMED' },
      data: { status: 'COMPLETED', completedAt: now },
    })
    if (updated.count !== 1) throw stateChanged()
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'event.complete',
      entity: 'Event',
      entityId: eventId,
      before: { status: 'CONFIRMED' },
      after: { status: 'COMPLETED', completedAt: now },
    })
    return { completedAt: now.toISOString() }
  })
}
