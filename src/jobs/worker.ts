import { systemCtx } from '@/lib/authz'
import { logger } from '@/lib/logger'
import { appearanceService } from '@/modules/appearance/service'
import { ensureQueues, getBoss, QUEUES } from './boss'
import { runDocumentsRender } from './handlers/documents-render'
import { runEventsComplete } from './handlers/events-complete'
import { recordHeartbeat } from './handlers/heartbeat'
import { runHoldsExpire } from './handlers/holds-expire'
import { runMaintenanceCleanup } from './handlers/maintenance-cleanup'
import { runRemindersReconcile, runRemindersSend, runRemindersStatus } from './handlers/reminders'
import {
  runSystemNotificationsSend,
  runSystemNotificationsStatus,
} from './handlers/system-notifications'

export async function startWorker(): Promise<{ stop(): Promise<void> }> {
  const boss = await getBoss()
  await ensureQueues(boss)
  await boss.schedule(QUEUES.heartbeat, '* * * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.heartbeat, async () => {
    await recordHeartbeat('worker.heartbeat', true)
  })
  await boss.work(QUEUES.ping, async (jobs) => {
    for (const j of jobs) logger.info({ data: j.data }, 'ping')
  })
  await boss.schedule(QUEUES.holdsExpire, '* * * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.holdsExpire, async () => {
    await runHoldsExpire()
  })
  await boss.schedule(QUEUES.eventsComplete, '0 * * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.eventsComplete, async () => {
    await runEventsComplete()
  })
  // 09:15 UTC: madrugada en México todo el año.
  await boss.schedule(QUEUES.maintenanceCleanup, '15 9 * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.maintenanceCleanup, async () => {
    await runMaintenanceCleanup()
  })
  await boss.work<{ documentId: string }>(QUEUES.documentsRender, async (jobs) => {
    await runDocumentsRender(jobs)
  })
  await boss.work<{ messageId: string; manual?: boolean }>(QUEUES.remindersSend, async (jobs) => {
    await runRemindersSend(jobs)
  })
  await boss.work<{ messageId: string }>(QUEUES.remindersStatus, async (jobs) => {
    await runRemindersStatus(jobs)
  })
  await boss.work<{ notificationId: string }>(QUEUES.systemNotificationsSend, async (jobs) => {
    await runSystemNotificationsSend(jobs)
  })
  await boss.work<{ notificationId: string }>(QUEUES.systemNotificationsStatus, async (jobs) => {
    await runSystemNotificationsStatus(jobs)
  })
  // 09:30 UTC: madrugada en México todo el año.
  await boss.schedule(QUEUES.remindersReconcile, '30 9 * * *', {}, { missed: 'once' })
  await boss.work(QUEUES.remindersReconcile, async () => {
    await runRemindersReconcile()
  })
  await appearanceService
    .ensureLogoAsset(systemCtx('worker:startup'))
    .catch((err: unknown) => logger.error({ err }, 'no se pudo preparar el logo de los documentos'))
  await recordHeartbeat('worker.heartbeat', true, 'arranque')
  logger.info('worker iniciado')
  return { stop: () => boss.stop({ graceful: true, timeout: 30_000 }) }
}

if (process.argv[1]?.endsWith('worker.ts')) {
  startWorker()
    .then(({ stop }) => {
      const shutdown = async (sig: string) => {
        logger.info({ sig }, 'apagando worker')
        await stop()
        process.exit(0)
      }
      process.on('SIGTERM', () => void shutdown('SIGTERM'))
      process.on('SIGINT', () => void shutdown('SIGINT'))
    })
    .catch((e) => {
      logger.fatal({ err: e }, 'worker no pudo iniciar')
      process.exit(1)
    })
}
