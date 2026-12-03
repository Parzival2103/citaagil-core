import type { EventStatus } from '@/generated/prisma/enums'
import { inScope, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors'
import { assertEventDetail } from '@/modules/events/visibility'

export type LockedEvent = { id: string; venueId: string; sellerId: string; status: EventStatus }

/** §5.4: candado real de la fila agregada. Toda mutación de un evento desde V2 empieza aquí. */
export async function lockEvent(tx: Tx, eventId: string): Promise<LockedEvent> {
  const rows = await tx.$queryRaw<
    { id: string; venue_id: string; seller_id: string; status: EventStatus }[]
  >`
    SELECT id, venue_id, seller_id, status::text AS status FROM events WHERE id = ${eventId} FOR UPDATE`
  const row = rows[0]
  if (!row) throw new NotFoundError('Evento')
  return { id: row.id, venueId: row.venue_id, sellerId: row.seller_id, status: row.status }
}

export async function lockEventInScope(tx: Tx, ctx: Ctx, eventId: string): Promise<LockedEvent> {
  const locked = await lockEvent(tx, eventId)
  if (!inScope(ctx, locked.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
  assertEventDetail(ctx, locked)
  return locked
}

export function stateChanged(): ConflictError {
  return new ConflictError(
    'STATE_CHANGED',
    'El evento cambió de estado. Recarga la página e inténtalo de nuevo.',
  )
}

export function assertStatus(locked: LockedEvent, allowed: readonly EventStatus[]): void {
  if (!allowed.includes(locked.status)) throw stateChanged()
}
