import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { lockEvent } from '@/modules/events/lock'
import { schedulingService } from '@/modules/scheduling/service'

export type ExpireHoldResult = { expired: boolean }

/**
 * P-03: única función de expiración. La llaman el cron `holds.expire` y, en línea, `holdEvent` /
 * `rescheduleEvent` cuando chocan con un apartado vencido. Idempotente por la clave de §5.5 y, aun
 * sin ella, por la escritura condicional `WHERE status = 'HOLD'`.
 */
export async function expireHoldIfDue(ctx: Ctx, eventId: string): Promise<ExpireHoldResult> {
  authorize(ctx, 'system.expireHold')
  const now = new Date()
  const head = await prisma.event.findUnique({
    where: { id: eventId },
    select: { status: true, holdExpiresAt: true },
  })
  if (!head || head.status !== 'HOLD' || !head.holdExpiresAt || head.holdExpiresAt > now) {
    return { expired: false }
  }
  const dueAt = head.holdExpiresAt
  const { data } = await withTx((tx) =>
    withIdempotency(
      tx,
      {
        scope: 'event.hold',
        key: `hold-expire:${eventId}:${dueAt.toISOString()}`,
        actorId: actorId(ctx),
        request: { eventId, holdExpiresAt: dueAt.toISOString() },
      },
      async (): Promise<ExpireHoldResult> => {
        await lockEvent(tx, eventId)
        const current = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: { status: true, holdExpiresAt: true },
        })
        // Bajo el candado: si alguien lo confirmó, canceló o extendió mientras tanto, no se toca.
        if (current.status !== 'HOLD' || current.holdExpiresAt?.getTime() !== dueAt.getTime()) {
          return { expired: false }
        }
        // D-14: V3 añade aquí "y no existe ningún Payment POSTED". En V2 no existe Payment, así
        // que la condición es vacuamente cierta.
        await schedulingService.deleteEventOccupancy(tx, eventId)
        const updated = await tx.event.updateMany({
          where: { id: eventId, status: 'HOLD' },
          data: { status: 'EXPIRED', expiredAt: now },
        })
        if (updated.count !== 1) return { expired: false }
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'event.expire',
          entity: 'Event',
          entityId: eventId,
          before: { status: 'HOLD', holdExpiresAt: dueAt },
          after: { status: 'EXPIRED', expiredAt: now },
        })
        return { expired: true }
      },
    ),
  )
  return data
}
