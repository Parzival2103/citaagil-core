import type { Prisma } from '@/generated/prisma/client'
import { authorize, can, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { appointmentScopeWhere, assertAppointmentAccess } from './access'

const listSelect = {
  id: true,
  startsAt: true,
  durationMin: true,
  timeZone: true,
  kind: true,
  status: true,
  customer: { select: { id: true, name: true, phone: true } },
  venue: { select: { id: true, name: true } },
  seller: { select: { id: true, name: true, phone: true } },
} as const

export const appointmentsQueries = {
  /** §7.2 Citas: lista de día o semana en el alcance (§4.2). */
  listRange(ctx: Ctx, p: { from: Date; to: Date; sellerId?: string; venueId?: string }) {
    authorize(ctx, 'appointment.write')
    return prisma.appointment.findMany({
      where: {
        AND: [
          appointmentScopeWhere(ctx),
          { startsAt: { gte: p.from, lt: p.to } },
          p.sellerId ? { sellerId: p.sellerId } : {},
          p.venueId ? { venueId: p.venueId } : {},
        ],
      },
      orderBy: { startsAt: 'asc' },
      select: listSelect,
    })
  },

  /** Inicio: las 5 siguientes programadas. */
  upcoming(ctx: Ctx, now: Date, take = 5) {
    authorize(ctx, 'appointment.write')
    return prisma.appointment.findMany({
      where: { AND: [appointmentScopeWhere(ctx), { status: 'SCHEDULED', startsAt: { gte: now } }] },
      orderBy: { startsAt: 'asc' },
      take,
      select: listSelect,
    })
  },

  /** Ficha de cliente: sus citas en alcance, la más reciente primero. */
  forCustomer(ctx: Ctx, customerId: string) {
    authorize(ctx, 'appointment.write')
    return prisma.appointment.findMany({
      where: { AND: [appointmentScopeWhere(ctx), { customerId }] },
      orderBy: { startsAt: 'desc' },
      take: 50,
      select: listSelect,
    })
  },

  async getForView(ctx: Ctx, id: string) {
    const appt = await prisma.appointment.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        venue: { select: { id: true, name: true } },
        seller: { select: { id: true, name: true, phone: true } },
      },
    })
    if (!appt) throw new NotFoundError('Cita')
    await assertAppointmentAccess(prisma, ctx, appt)
    return appt
  },

  /** P/A: quién puede atender la cita (del salón, o afín al actor si no hay salón). */
  async sellerOptions(ctx: Ctx, venueId: string | null) {
    authorize(ctx, 'appointment.manage', venueId ?? undefined)
    if (ctx.venueIds !== 'ALL' && ctx.venueIds.length === 0) throw new ForbiddenError()
    // Sin salón y con alcance total no se filtra por salón (un `{}` dentro de `OR` no es "todos").
    const where: Prisma.UserWhereInput =
      !venueId && ctx.venueIds === 'ALL'
        ? { archivedAt: null }
        : {
            archivedAt: null,
            OR: [
              { role: 'OWNER' },
              {
                venueAssignments: {
                  some: {
                    venueId: venueId ? venueId : { in: ctx.venueIds === 'ALL' ? [] : ctx.venueIds },
                  },
                },
              },
            ],
          }
    const users = await prisma.user.findMany({
      where,
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
    })
    return users.map((u) => ({ id: u.id, name: u.name, hasPhone: Boolean(u.phone) }))
  },

  /** Aviso del alta: "No recibirá avisos por WhatsApp" si el vendedor no tiene teléfono. */
  async actorHasPhone(ctx: Ctx): Promise<boolean> {
    authorize(ctx, 'appointment.write')
    if (ctx.actor.kind !== 'user') throw new ForbiddenError()
    const me = await prisma.user.findUnique({
      where: { id: ctx.actor.id },
      select: { phone: true },
    })
    return Boolean(me?.phone)
  },

  /** El actor puede gestionar citas de otros (para mostrar filtros y acciones). */
  canManage(ctx: Ctx): boolean {
    return can(ctx, 'appointment.manage')
  },
}

export type AppointmentListRow = Awaited<ReturnType<typeof appointmentsQueries.listRange>>[number]
