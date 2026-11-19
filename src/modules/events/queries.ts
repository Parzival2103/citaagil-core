import { authorize, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { addLocalDays, type LocalDate } from '@/lib/time'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import type { EventStatus } from '@/generated/prisma/enums'

/** Lo que se pinta en el calendario: interés (sin ocupación) y ocupación real. */
export const CALENDAR_STATUSES = [
  'DRAFT',
  'QUOTED',
  'HOLD',
  'CONFIRMED',
  'COMPLETED',
] as const satisfies readonly EventStatus[]

export type CalendarMarker = {
  eventId: string
  customerName: string
  eventDate: string
  status: EventStatus
}

function venueScopeAnd(venueId: string | 'todos', ctx: Ctx) {
  return {
    AND: [venueId === 'todos' ? {} : { venueId }, scopeFilter(ctx)],
  }
}

export const eventsQueries = {
  async listOnDate(ctx: Ctx, venueId: string | 'todos', date: LocalDate) {
    authorize(ctx, 'venue.read')
    const rows = await prisma.event.findMany({
      where: {
        eventDate: date,
        status: { in: [...CALENDAR_STATUSES] },
        ...venueScopeAnd(venueId, ctx),
      },
      include: { customer: { select: { name: true } }, venue: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    })
    return rows.map((r) => ({
      eventId: r.id,
      customerName: r.customer.name,
      status: r.status,
      venueName: r.venue.name,
    }))
  },
  /** Un marcador por evento del mes (interés u ocupación real); el llamador agrupa por `eventDate`. */
  async listByMonth(
    ctx: Ctx,
    venueId: string | 'todos',
    monthStart: LocalDate,
  ): Promise<CalendarMarker[]> {
    authorize(ctx, 'venue.read')
    const nextMonth = addLocalDays(monthStart, 31).slice(0, 7) + '-01'
    const rows = await prisma.event.findMany({
      where: {
        eventDate: { gte: monthStart, lt: nextMonth },
        status: { in: [...CALENDAR_STATUSES] },
        ...venueScopeAnd(venueId, ctx),
      },
      include: { customer: { select: { name: true } } },
      orderBy: { eventDate: 'asc' },
    })
    return rows.map((r) => ({
      eventId: r.id,
      customerName: r.customer.name,
      eventDate: r.eventDate,
      status: r.status,
    }))
  },
  async listAgenda(ctx: Ctx, venueId: string | 'todos', from: LocalDate, to: LocalDate) {
    authorize(ctx, 'venue.read')
    return prisma.event.findMany({
      where: {
        eventDate: { gte: from, lte: to },
        status: { in: [...CALENDAR_STATUSES] },
        ...venueScopeAnd(venueId, ctx),
      },
      include: { customer: { select: { name: true } }, venue: { select: { name: true } } },
      orderBy: { eventDate: 'asc' },
    })
  },
  async getDetailInScope(ctx: Ctx, id: string) {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        customer: true,
        venue: { select: { name: true, occupancyMode: true, capacity: true } },
        seller: { select: { name: true } },
        lines: { where: { removedAt: null }, orderBy: { createdAt: 'asc' } },
      },
    })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId))
      throw new ForbiddenError('Este salón está fuera de tu alcance')
    return event
  },
  /** Candidatos para "cambiar vendedor": P/A con alcance sobre el salón; solo quien puede abrir
   * ese evento (propietarios y asignados), sin revelar usuarios de otros salones (D-05, D-20). */
  async listSellerCandidates(ctx: Ctx, venueId: string) {
    authorize(ctx, 'event.manage', venueId)
    return prisma.user.findMany({
      where: {
        archivedAt: null,
        OR: [{ role: 'OWNER' }, { venueAssignments: { some: { venueId } } }],
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
  },
  /** Hechos de este evento. Quien puede abrir el evento los ve; no usa `audit.read` (solo P). */
  async listHistory(ctx: Ctx, eventId: string) {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { venueId: true },
    })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId))
      throw new ForbiddenError('Este salón está fuera de tu alcance')
    const rows = await prisma.auditLog.findMany({
      where: { entity: 'Event', entityId: eventId },
      // El más reciente primero; el id (UUIDv7) desempata los hechos del mismo instante.
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      select: { id: true, action: true, actorId: true, actorLabel: true, reason: true, at: true },
    })
    const actorIds = [...new Set(rows.flatMap((row) => (row.actorId ? [row.actorId] : [])))]
    const users =
      actorIds.length === 0
        ? []
        : await prisma.user.findMany({
            where: { id: { in: actorIds } },
            select: { id: true, name: true },
          })
    const names = new Map(users.map((user) => [user.id, user.name]))
    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      actorName: (row.actorId ? names.get(row.actorId) : undefined) ?? row.actorLabel,
      reason: row.reason,
      at: row.at,
    }))
  },
  /**
   * Conteo para el avance del asistente: apartados reales (sin borradores ni cotizados).
   * `latestId` es el apartado vigente más reciente (Apartado o Confirmado), el que puede recibir un abono.
   */
  async bookingSummary(ctx: Ctx): Promise<{ count: number; latestId: string | null }> {
    authorize(ctx, 'settings.manage')
    const statuses: EventStatus[] = ['HOLD', 'CONFIRMED', 'COMPLETED', 'EXPIRED']
    const open: EventStatus[] = ['HOLD', 'CONFIRMED']
    const [count, latest] = await Promise.all([
      prisma.event.count({ where: { status: { in: statuses } } }),
      prisma.event.findFirst({
        where: { status: { in: open } },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      }),
    ])
    return { count, latestId: latest?.id ?? null }
  },
}
