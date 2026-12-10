import { inScope, type Ctx } from '@/lib/authz'
import { prisma, type Tx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { lockEvent, type LockedEvent } from '@/modules/events/lock'
import { eventVisibility } from '@/modules/events/visibility'

/** Candado del evento. Fuera de alcance responde igual que un id inexistente (D-20). */
export async function lockGuaranteeEvent(tx: Tx, ctx: Ctx, eventId: string): Promise<LockedEvent> {
  const locked = await lockEvent(tx, eventId)
  if (!inScope(ctx, locked.venueId) || eventVisibility(ctx, locked) !== 'full') {
    throw new NotFoundError('Evento')
  }
  return locked
}

/** `event_id` y `payment_id` de una garantía son inmutables: leerlos antes del candado es seguro. */
export async function guaranteeHead(
  guaranteeId: string,
): Promise<{ eventId: string; paymentId: string | null }> {
  const head = await prisma.damageGuarantee.findUnique({
    where: { id: guaranteeId },
    select: { eventId: true, paymentId: true },
  })
  if (!head) throw new NotFoundError('Garantía')
  return head
}
