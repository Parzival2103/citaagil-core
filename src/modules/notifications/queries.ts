import type { Prisma } from '@/generated/prisma/client'
import type { MessageStatus } from '@/generated/prisma/enums'
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { appointmentScopeWhere, assertAppointmentScope } from '@/modules/appointments/access'
import { parseEnabledModules } from '@/modules/appearance/schemas'

export const MESSAGE_TABS = ['pendientes', 'aceptados', 'enviados', 'fallidos', 'inciertos', 'cancelados'] as const
export type MessageTab = (typeof MESSAGE_TABS)[number]

const TAB_STATUSES: Record<MessageTab, MessageStatus[]> = {
  pendientes: ['PENDING', 'SENDING'],
  aceptados: ['ACCEPTED'],
  enviados: ['SENT'],
  fallidos: ['FAILED', 'FAILED_PROVIDER'],
  inciertos: ['UNCERTAIN'],
  cancelados: ['CANCELLED'],
}

const messageSelect = {
  id: true,
  templateKey: true,
  recipientRole: true,
  scheduleVersion: true,
  scheduledFor: true,
  status: true,
  recipientPhone: true,
  renderedBody: true,
  attempts: true,
  firstAttemptAt: true,
  lastErrorKind: true,
  lastErrorDetail: true,
  cancelReason: true,
  staleAt: true,
  staleReason: true,
  sentAt: true,
  reconcileNote: true,
  appointment: {
    select: {
      id: true,
      startsAt: true,
      timeZone: true,
      status: true,
      scheduleVersion: true,
      customer: { select: { name: true, phone: true } },
      seller: { select: { name: true, phone: true } },
    },
  },
} as const

/** D-24: con el módulo apagado la pantalla no existe. Sin importar `appearance/service` (frontera de módulo). */
async function assertOn(): Promise<void> {
  const row = await prisma.settings.findUniqueOrThrow({ where: { id: 1 }, select: { enabledModules: true } })
  if (!parseEnabledModules(row.enabledModules).notifications) throw new ForbiddenError('Módulo apagado')
}

export const notificationsQueries = {
  /** §7.2 Mensajes (P/A, módulo encendido), con el alcance de la cita. */
  async countUncertain(ctx: Ctx): Promise<number> {
    authorize(ctx, 'message.manage')
    await assertOn()
    return prisma.outboundMessage.count({
      where: {
        status: 'UNCERTAIN',
        appointment: appointmentScopeWhere(ctx),
      },
    })
  },

  async tabCounts(ctx: Ctx): Promise<Record<MessageTab, number>> {
    authorize(ctx, 'message.manage')
    await assertOn()
    const grouped = await prisma.outboundMessage.groupBy({
      by: ['status'],
      where: { appointment: appointmentScopeWhere(ctx) },
      _count: { _all: true },
    })
    const byStatus = new Map(grouped.map((row) => [row.status, row._count._all]))
    return Object.fromEntries(
      MESSAGE_TABS.map((tab) => [
        tab,
        TAB_STATUSES[tab].reduce((sum, status) => sum + (byStatus.get(status) ?? 0), 0),
      ]),
    ) as Record<MessageTab, number>
  },

  async list(ctx: Ctx, tab: MessageTab) {
    authorize(ctx, 'message.manage')
    await assertOn()
    const where: Prisma.OutboundMessageWhereInput = {
      status: { in: TAB_STATUSES[tab] },
      appointment: appointmentScopeWhere(ctx),
    }
    return prisma.outboundMessage.findMany({
      where,
      orderBy: { scheduledFor: tab === 'pendientes' ? 'asc' : 'desc' },
      take: 200,
      select: messageSelect,
    })
  },

  async forAppointment(ctx: Ctx, appointmentId: string) {
    authorize(ctx, 'message.manage')
    await assertOn()
    const appt = await prisma.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      select: { venueId: true, sellerId: true },
    })
    await assertAppointmentScope(prisma, ctx, appt)
    return prisma.outboundMessage.findMany({
      where: { appointmentId },
      orderBy: [{ scheduleVersion: 'desc' }, { scheduledFor: 'asc' }],
      select: messageSelect,
    })
  },

  async templates(ctx: Ctx) {
    authorize(ctx, 'template.manage')
    await assertOn()
    return prisma.messageTemplate.findMany({ orderBy: { key: 'asc' } })
  },
}

export type MessageRow = Awaited<ReturnType<typeof notificationsQueries.list>>[number]
