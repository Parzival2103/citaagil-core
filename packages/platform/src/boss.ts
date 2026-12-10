import { PgBoss, fromPrisma, type SendOptions } from 'pg-boss'

export type BossLogger = {
  error: (obj: Record<string, unknown>, msg: string) => void
}

export type CreateBossManagerOptions = {
  connectionString: string
  schema?: string
  applicationName?: string
  logger: BossLogger
  /** Cada app registra sus colas de dominio aquí. */
  ensureQueues: (boss: PgBoss) => Promise<void>
}

/**
 * Arranque mínimo de pg-boss (singleton perezoso). Las colas y handlers de dominio viven en la app.
 */
export function createBossManager(opts: CreateBossManagerOptions) {
  let instance: Promise<PgBoss> | null = null

  function getBoss(): Promise<PgBoss> {
    if (!instance) {
      instance = (async () => {
        const boss = new PgBoss({
          connectionString: opts.connectionString,
          schema: opts.schema ?? 'pgboss',
          application_name: opts.applicationName ?? 'platform-boss',
        })
        boss.on('error', (e) => opts.logger.error({ err: e }, 'pg-boss error'))
        await boss.start()
        await opts.ensureQueues(boss)
        return boss
      })()
    }
    return instance
  }

  async function stopBoss(): Promise<void> {
    const current = instance
    instance = null
    if (!current) return
    try {
      await (await current).stop({ graceful: false })
    } catch {
      // Ya detenida o nunca arrancó.
    }
  }

  /** Encola dentro de la transacción Prisma: si hace rollback, el trabajo también. */
  function enqueueInTx(
    tx: unknown,
    queue: string,
    data: object,
    sendOpts: SendOptions = {},
  ): Promise<string | null> {
    return getBoss().then((boss) =>
      boss.send(queue, data, { ...sendOpts, db: fromPrisma(tx as never) }),
    )
  }

  return { getBoss, stopBoss, enqueueInTx, fromPrisma }
}

export { fromPrisma }
export type { PgBoss, SendOptions }
