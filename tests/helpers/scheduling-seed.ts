import { truncateAll } from './db'
import type { EventStatus } from '@/generated/prisma/enums'
import type { Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { periodFor } from '@/modules/scheduling/period'
import { schedulingService } from '@/modules/scheduling/service'
import { settingsService } from '@/modules/settings/service'

export const TZ = 'America/Tijuana'

export const owner: Ctx = {
  actor: { kind: 'user', id: 'u-owner', role: 'OWNER', name: 'Dueña' },
  venueIds: 'ALL',
}
export const adminOf = (...venueIds: string[]): Ctx => ({
  actor: { kind: 'user', id: 'u-admin', role: 'ADMIN', name: 'Admin' },
  venueIds,
})
export const sellerOf = (...venueIds: string[]): Ctx => ({
  actor: { kind: 'user', id: 'u-seller', role: 'SELLER', name: 'Vendedora' },
  venueIds,
})

/** Base vacía + `Company`/`Settings` por defecto (zona America/Tijuana, `holdHours` 48) + 3 usuarios. */
export async function resetScheduling(): Promise<void> {
  await truncateAll()
  await settingsService.ensureDefaults()
  await prisma.user.createMany({
    data: [
      { id: 'u-owner', name: 'Dueña', email: 'owner@x.test', role: 'OWNER' },
      { id: 'u-admin', name: 'Admin', email: 'admin@x.test', role: 'ADMIN' },
      { id: 'u-seller', name: 'Vendedora', email: 'seller@x.test', role: 'SELLER' },
    ],
  })
}

export function seedVenue(
  data: {
    name?: string
    occupancyMode?: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
    bufferBeforeMin?: number
    bufferAfterMin?: number
  } = {},
) {
  return prisma.venue.create({
    data: {
      name: data.name ?? 'Salón Jardín',
      occupancyMode: data.occupancyMode ?? 'FULL_DAY',
      bufferBeforeMin: data.bufferBeforeMin ?? 0,
      bufferAfterMin: data.bufferAfterMin ?? 0,
    },
  })
}

let customerSeq = 0
export async function seedEvent(
  venueId: string,
  data: { eventDate?: string; status?: EventStatus } = {},
) {
  customerSeq += 1
  const customer = await prisma.customer.create({
    data: {
      name: `Cliente ${customerSeq}`,
      phone: `66400${String(customerSeq).padStart(5, '0')}`,
    },
  })
  return prisma.event.create({
    data: {
      customerId: customer.id,
      venueId,
      sellerId: 'u-seller',
      commissionRateBps: 0,
      status: data.status ?? 'DRAFT',
      eventDate: data.eventDate ?? '2030-03-16',
      timeZone: TZ,
    },
  })
}

/**
 * Evento en HOLD con su ocupación de día completo, escrito sin `holdEvent` (que llega en Task 6).
 * Solo para salones `FULL_DAY`.
 */
export async function seedHeldEvent(
  venueId: string,
  data: { eventDate?: string; holdExpiresAt: Date },
) {
  const event = await seedEvent(venueId, { eventDate: data.eventDate ?? '2030-03-16' })
  const venue = await prisma.venue.findUniqueOrThrow({ where: { id: venueId } })
  const period = periodFor(venue, {
    date: event.eventDate,
    startLocal: null,
    endLocal: null,
    endsNextDay: false,
    timeZone: TZ,
  })
  await withTx(async (tx) => {
    await schedulingService.insertEventOccupancy(tx, {
      eventId: event.id,
      venueId,
      period,
      createdById: null,
      label: { venueName: venue.name, date: event.eventDate },
    })
    await tx.event.update({
      where: { id: event.id },
      data: { status: 'HOLD', holdExpiresAt: data.holdExpiresAt },
    })
  })
  return event
}

export async function occupancyOf(
  eventId: string,
): Promise<{ venueId: string; start: Date; end: Date } | null> {
  const rows = await prisma.$queryRaw<{ venue_id: string; start: Date; end: Date }[]>`
    SELECT venue_id, lower(period) AS start, upper(period) AS "end"
    FROM occupancies WHERE event_id = ${eventId}`
  const row = rows[0]
  return row ? { venueId: row.venue_id, start: row.start, end: row.end } : null
}

export function auditOf(eventId: string) {
  return prisma.auditLog.findMany({
    where: { entity: 'Event', entityId: eventId },
    orderBy: [{ at: 'asc' }, { id: 'asc' }],
  })
}
