import { authorize, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { addLocalDays, type LocalDate } from '@/lib/time'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'

export type CalendarMarker = { eventId: string; customerName: string; eventDate: string }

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
        status: { in: ['DRAFT', 'QUOTED'] },
        ...venueScopeAnd(venueId, ctx),
      },
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: 'asc' },
    })
    return rows.map((r) => ({ eventId: r.id, customerName: r.customer.name }))
  },
  /** Un marcador por evento con interés en el mes; el llamador agrupa por `eventDate` en memoria. */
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
        status: { in: ['DRAFT', 'QUOTED'] },
        ...venueScopeAnd(venueId, ctx),
      },
      include: { customer: { select: { name: true } } },
      orderBy: { eventDate: 'asc' },
    })
    return rows.map((r) => ({ eventId: r.id, customerName: r.customer.name, eventDate: r.eventDate }))
  },
  async listAgenda(ctx: Ctx, venueId: string | 'todos', from: LocalDate, to: LocalDate) {
    authorize(ctx, 'venue.read')
    return prisma.event.findMany({
      where: {
        eventDate: { gte: from, lte: to },
        status: { in: ['DRAFT', 'QUOTED'] },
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
        venue: { select: { name: true } },
        seller: { select: { name: true } },
        lines: { orderBy: { createdAt: 'asc' } },
      },
    })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
    return event
  },
  /** Candidatos para "cambiar vendedor" (Task 12). Gateado por `event.manage` (P/A), no por
   * `user.manage` (sería solo P) — administrar usuarios y reasignar un evento son permisos distintos. */
  async listSellerCandidates(ctx: Ctx) {
    authorize(ctx, 'event.manage')
    return prisma.user.findMany({
      where: { archivedAt: null },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
  },
}
