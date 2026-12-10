import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { lockEvent, stateChanged } from '@/modules/events/lock'
import { guaranteesService } from '@/modules/guarantees/service'
import { isExpirable } from '@/modules/payments/domain/balance'
import { paymentsService } from '@/modules/payments/service'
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
  const key = `hold-expire:${eventId}:${dueAt.toISOString()}`
  return withTx(async (tx) => {
    await lockEvent(tx, eventId)
    const current = await tx.event.findUniqueOrThrow({
      where: { id: eventId },
      select: { status: true, holdExpiresAt: true },
    })
    // Bajo el candado: si alguien lo confirmó, canceló, extendió o ya lo expiró, no se toca. Un
    // "no hice nada" no se guarda: con la misma clave se repetiría aunque el apartado vuelva a ser
    // expirable con ese mismo vencimiento. Si otro disparo ya lo expiró, se devuelve su respuesta.
    if (current.status !== 'HOLD' || current.holdExpiresAt?.getTime() !== dueAt.getTime()) {
      const previous = await tx.idempotencyRecord.findUnique({
        where: { scope_key: { scope: 'event.hold', key } },
      })
      return (previous?.responseJson as ExpireHoldResult | null) ?? { expired: false }
    }
    // D-14 (decisión 2 de V3) y V6a (decisión 5): con dinero neto recibido o en revisión no expira.
    // Sin registro idempotente, para que expire en cuanto el cobrado vuelva a 0 (anulación o
    // devolución) y no quede nada en revisión (rechazo).
    const collectedNow = await paymentsService.collectedFor(tx, eventId)
    const inReviewNow = await paymentsService.inReviewFor(tx, eventId)
    if (
      !isExpirable({
        status: current.status,
        holdExpiresAt: current.holdExpiresAt,
        collected: collectedNow,
        inReview: inReviewNow,
        guaranteeInPlay: await guaranteesService.inPlayFor(tx, eventId),
        now,
      })
    ) {
      return { expired: false }
    }
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.hold',
        key,
        actorId: actorId(ctx),
        request: { eventId, holdExpiresAt: dueAt.toISOString() },
      },
      async (): Promise<ExpireHoldResult> => {
        await schedulingService.deleteEventOccupancy(tx, eventId)
        const updated = await tx.event.updateMany({
          where: { id: eventId, status: 'HOLD' },
          data: { status: 'EXPIRED', expiredAt: now },
        })
        if (updated.count !== 1) throw stateChanged()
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
    )
    return data
  })
}
