import type { MessageStatus } from '@/generated/prisma/enums'
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { assertArea, currentPlan } from '@/lib/plan'
import type { SystemNotificationKind, SystemNotificationPayload } from './domain/payload'

/** Sin el área de WhatsApp la pantalla no existe (mismo guardia que `notificationsQueries`). */
async function assertOn(): Promise<void> {
  assertArea(currentPlan().name, 'whatsapp')
}

export type SystemNotificationRow = {
  id: string
  kind: SystemNotificationKind
  status: MessageStatus
  createdAt: Date
  /** Texto tal como salió; `null` mientras el aviso no se haya reclamado para enviarse. */
  renderedBody: string | null
  lastErrorDetail: string | null
  /** Para mostrar el texto de un aviso que aún no sale; la pantalla no lo imprime tal cual. */
  payload: SystemNotificationPayload
}

export const systemNotificationsQueries = {
  /** Spec §9: los últimos avisos del grupo, el más reciente primero. Mismo permiso que Mensajes. */
  async recent(ctx: Ctx, limit = 50): Promise<SystemNotificationRow[]> {
    authorize(ctx, 'message.manage')
    await assertOn()
    const rows = await prisma.systemNotification.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        kind: true,
        status: true,
        createdAt: true,
        renderedBody: true,
        lastErrorDetail: true,
        payload: true,
      },
    })
    return rows.map((r) => ({
      ...r,
      kind: r.kind as SystemNotificationKind,
      payload: r.payload as unknown as SystemNotificationPayload,
    }))
  },
}
