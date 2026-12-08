import type { EventStatus } from '@/generated/prisma/enums'
import { inScope, type Ctx } from '@/lib/authz'
import { ForbiddenError } from '@/lib/errors'

export type DetailAccess = 'full' | 'row' | 'none'

type ScheduleBase = {
  eventId: string
  sellerName: string
  venueName: string
  eventDate: string
  status: EventStatus
  startLocal: string | null
  endLocal: string | null
  endsNextDay: boolean
}

export type EventScheduleItem =
  | (ScheduleBase & { visibility: 'full'; customerName: string })
  | (ScheduleBase & { visibility: 'row'; customerName: string })

/** D-34. El sistema no se recorta. Fuera del salón es `none` aunque el rol sea propietario de otro alcance. */
export function eventVisibility(
  ctx: Ctx,
  event: { venueId: string; sellerId: string },
): DetailAccess {
  if (ctx.actor.kind === 'system') return 'full'
  if (!inScope(ctx, event.venueId)) return 'none'
  if (ctx.actor.role !== 'SELLER') return 'full'
  return ctx.actor.id === event.sellerId ? 'full' : 'row'
}

/** Después del alcance. El compañero recibe el texto genérico, no «fuera de tu alcance». */
export function assertEventDetail(ctx: Ctx, event: { venueId: string; sellerId: string }): void {
  if (ctx.actor.kind === 'system') return
  if (eventVisibility(ctx, event) !== 'full') throw new ForbiddenError()
}

export function scheduleTitle(item: EventScheduleItem): string {
  return item.visibility === 'full' ? item.customerName : item.sellerName
}

export function presentSchedule(
  ctx: Ctx,
  row: {
    id: string
    venueId: string
    sellerId: string
    eventDate: string
    status: EventStatus
    startLocal: string | null
    endLocal: string | null
    endsNextDay: boolean
    customer: { name: string }
    venue: { name: string }
    seller: { name: string }
  },
): EventScheduleItem | null {
  const access = eventVisibility(ctx, row)
  if (access === 'none') return null
  const base = {
    eventId: row.id,
    sellerName: row.seller.name,
    venueName: row.venue.name,
    eventDate: row.eventDate,
    status: row.status,
    startLocal: row.startLocal,
    endLocal: row.endLocal,
    endsNextDay: row.endsNextDay,
  }
  const named = { ...base, customerName: row.customer.name }
  if (access === 'row') return { visibility: 'row', ...named }
  return { visibility: 'full', ...named }
}
