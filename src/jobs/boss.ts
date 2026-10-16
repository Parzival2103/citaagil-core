import { PgBoss, fromPrisma, type SendOptions } from 'pg-boss'
import { env } from '@/lib/config'
import type { Tx } from '@/lib/db'
import { logger } from '@/lib/logger'
import { QUEUES } from './queues'
export { QUEUES }

let instance: Promise<PgBoss> | null = null

export function getBoss(): Promise<PgBoss> {
  if (!instance) {
    instance = (async () => {
      const boss = new PgBoss({
        connectionString: env.DATABASE_URL,
        schema: 'pgboss',
        application_name: 'citaagil-boss',
      })
      boss.on('error', (e) => logger.error({ err: e }, 'pg-boss error'))
      await boss.start()
      return boss
    })()
  }
  return instance
}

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
}

/** Encola dentro de la transacción Prisma: si la transacción hace rollback, el trabajo también. */
export function enqueueInTx(
  tx: Tx,
  queue: string,
  data: object,
  opts: SendOptions = {},
): Promise<string | null> {
  return getBoss().then((boss) => boss.send(queue, data, { ...opts, db: fromPrisma(tx) }))
}
