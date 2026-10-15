import { logger } from '@/lib/logger'
import { ensureQueues, getBoss, QUEUES } from './boss'
import { recordHeartbeat } from './handlers/heartbeat'
import { runEventsComplete } from './handlers/events-complete'
import { runHoldsExpire } from './handlers/holds-expire'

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
