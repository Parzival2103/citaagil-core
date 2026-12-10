import { createBossManager, type PgBoss, type SendOptions } from '@citaagil/platform/boss'
import { env } from '@/lib/config'
import type { Tx } from '@/lib/db'
import { logger } from '@/lib/logger'
import {
  QUEUES,
  REMINDERS_SEND_RETRY_LIMIT,
  REMINDERS_STATUS_RETRY_LIMIT,
  SYSTEM_SEND_RETRY_LIMIT,
  SYSTEM_STATUS_RETRY_LIMIT,
} from './queues'
export { QUEUES }

export async function ensureQueues(boss: PgBoss): Promise<void> {
  await boss.createQueue(QUEUES.ping, {
    retryLimit: 2,
    retryDelay: 5,
    retryBackoff: true,
    expireInSeconds: 60,
  })
  await boss.createQueue(QUEUES.heartbeat, { retryLimit: 0, expireInSeconds: 30 })
  await boss.createQueue(QUEUES.holdsExpire, { retryLimit: 0, expireInSeconds: 120 })
  await boss.createQueue(QUEUES.eventsComplete, { retryLimit: 0, expireInSeconds: 900 })
  await boss.createQueue(QUEUES.maintenanceCleanup, { retryLimit: 0, expireInSeconds: 600 })
  // §8.3: retryLimit 3 (4 intentos), backoff, 180 s por intento.
  await boss.createQueue(QUEUES.documentsRender, {
    retryLimit: 3,
    retryDelay: 5,
    retryBackoff: true,
    expireInSeconds: 180,
  })
  // §8.3: la DLQ guarda los avisos que agotaron sus intentos, para inspección.
  await boss.createQueue(QUEUES.remindersDlq, { retryLimit: 0 })
  await boss.createQueue(QUEUES.remindersSend, {
    retryLimit: REMINDERS_SEND_RETRY_LIMIT,
    retryBackoff: true,
    retryDelay: 30,
    retryDelayMax: 600,
    expireInSeconds: 120,
    deadLetter: QUEUES.remindersDlq,
  })
  await boss.createQueue(QUEUES.remindersStatus, {
    retryLimit: REMINDERS_STATUS_RETRY_LIMIT,
    retryBackoff: true,
    retryDelay: 60,
    expireInSeconds: 60,
  })
  await boss.createQueue(QUEUES.remindersReconcile, { retryLimit: 0, expireInSeconds: 600 })
  // Avisos del sistema al grupo: misma política que los recordatorios, con su propia DLQ.
  await boss.createQueue(QUEUES.systemNotificationsDlq, { retryLimit: 0 })
  await boss.createQueue(QUEUES.systemNotificationsSend, {
    retryLimit: SYSTEM_SEND_RETRY_LIMIT,
    retryBackoff: true,
    retryDelay: 30,
    retryDelayMax: 600,
    expireInSeconds: 120,
    deadLetter: QUEUES.systemNotificationsDlq,
  })
  await boss.createQueue(QUEUES.systemNotificationsStatus, {
    retryLimit: SYSTEM_STATUS_RETRY_LIMIT,
    retryBackoff: true,
    retryDelay: 60,
    expireInSeconds: 60,
  })
}

const bossManager = createBossManager({
  connectionString: env.DATABASE_URL,
  schema: 'pgboss',
  applicationName: 'citaagil-boss',
  logger,
  ensureQueues,
})

export const getBoss = bossManager.getBoss
export const stopBoss = bossManager.stopBoss

/** Encola dentro de la transacción Prisma: si la transacción hace rollback, el trabajo también. */
export function enqueueInTx(
  tx: Tx,
  queue: string,
  data: object,
  opts: SendOptions = {},
): Promise<string | null> {
  return bossManager.enqueueInTx(tx, queue, data, opts)
}
