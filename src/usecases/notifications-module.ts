import { prisma, type Tx } from '@/lib/db'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { assertModule } from '@/modules/appearance/service'

/** Decisión 3 de V5: con `notifications` apagado no nacen mensajes; las citas siguen. */
export async function notificationsOn(tx: Tx): Promise<boolean> {
  const row = await tx.settings.findUniqueOrThrow({ where: { id: 1 }, select: { enabledModules: true } })
  return parseEnabledModules(row.enabledModules).notifications
}

/** Mensajes y plantillas reciben `Forbidden` con el módulo apagado (D-24). */
export async function assertNotificationsOn(): Promise<void> {
  const row = await prisma.settings.findUniqueOrThrow({
    where: { id: 1 },
    select: { enabledModules: true },
  })
  assertModule(parseEnabledModules(row.enabledModules), 'notifications')
}
