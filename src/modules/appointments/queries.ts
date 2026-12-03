import type { AppointmentKind, AppointmentStatus } from '@/generated/prisma/enums'
import type { Prisma } from '@/generated/prisma/client'
import { authorize, can, inScope, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import {
  appointmentScopeWhere,
  appointmentVisibility,
  sellerSharesScope,
} from './access'

const listSelect = {
  id: true,
  sellerId: true,
  venueId: true,
  startsAt: true,
  durationMin: true,
  timeZone: true,
  kind: true,
  status: true,
  customer: { select: { id: true, name: true, phone: true } },
  venue: { select: { id: true, name: true } },
  seller: { select: { id: true, name: true, phone: true } },
} as const

type ListDbRow = Prisma.AppointmentGetPayload<{ select: typeof listSelect }>

type AppointmentRowBase = {
  id: string
  startsAt: Date
  timeZone: string
  kind: AppointmentKind
  status: AppointmentStatus
  sellerName: string
  venueName: string | null
}

export type AppointmentListRow =
  | (ListDbRow & { visibility: 'full' })
  | (AppointmentRowBase & { visibility: 'row' })

const viewInclude = {
  customer: { select: { id: true, name: true, phone: true } },
  venue: { select: { id: true, name: true } },
  seller: { select: { id: true, name: true, phone: true } },
} as const

type ViewDbRow = Prisma.AppointmentGetPayload<{ include: typeof viewInclude }>

export type AppointmentViewRow = AppointmentRowBase & { visibility: 'row' }

export type AppointmentView =
  | (ViewDbRow & { visibility: 'full' })
  | AppointmentViewRow

function presentAppointment(ctx: Ctx, row: ListDbRow): AppointmentListRow {
  const access = appointmentVisibility(ctx, row, true)
  if (access === 'row') {
    return {
      visibility: 'row',
      id: row.id,
      startsAt: row.startsAt,
      timeZone: row.timeZone,
      kind: row.kind,
      status: row.status,
      sellerName: row.seller.name,
      venueName: row.venue?.name ?? null,
    }
  }
  return { visibility: 'full', ...row }
}

export function appointmentListTitle(row: AppointmentListRow): string {
  return row.visibility === 'full' ? row.customer.name : row.sellerName
}

export const appointmentsQueries = {
  /** §7.2 Citas: lista de día o semana en el alcance (§4.2). */
  async listRange(ctx: Ctx, p: { from: Date; to: Date; sellerId?: string; venueId?: string }) {
    authorize(ctx, 'appointment.write')
    const rows = await prisma.appointment.findMany({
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
    return rows.map((row) => presentAppointment(ctx, row))
  },

  /** Inicio: las 5 siguientes programadas. */
  async upcoming(ctx: Ctx, now: Date, take = 5) {
    authorize(ctx, 'appointment.write')
    const rows = await prisma.appointment.findMany({
      where: { AND: [appointmentScopeWhere(ctx), { status: 'SCHEDULED', startsAt: { gte: now } }] },
      orderBy: { startsAt: 'asc' },
      take,
      select: listSelect,
    })
    return rows.map((row) => presentAppointment(ctx, row))
  },

  /** Ficha de cliente: sus citas en alcance, la más reciente primero. */
  async forCustomer(ctx: Ctx, customerId: string) {
    authorize(ctx, 'appointment.write')
    const rows = await prisma.appointment.findMany({
      where: { AND: [appointmentScopeWhere(ctx), { customerId }] },
      orderBy: { startsAt: 'desc' },
      take: 50,
      select: listSelect,
    })
    return rows.map((row) => presentAppointment(ctx, row))
  },

  async getForView(ctx: Ctx, id: string): Promise<AppointmentView> {
    authorize(ctx, 'appointment.write')
    const appt = await prisma.appointment.findUnique({
      where: { id },
      include: viewInclude,
    })
    if (!appt) throw new NotFoundError('Cita')
    const inScopeOrShared = appt.venueId
      ? inScope(ctx, appt.venueId)
      : await sellerSharesScope(prisma, ctx, appt.sellerId)
    const access = appointmentVisibility(ctx, appt, inScopeOrShared)
    if (access === 'none') throw new ForbiddenError('Esta cita está fuera de tu alcance')
    if (access === 'row') {
      return {
        visibility: 'row',
        id: appt.id,
        startsAt: appt.startsAt,
        timeZone: appt.timeZone,
        kind: appt.kind,
        status: appt.status,
        sellerName: appt.seller.name,
        venueName: appt.venue?.name ?? null,
      }
    }
    return { ...appt, visibility: 'full' }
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