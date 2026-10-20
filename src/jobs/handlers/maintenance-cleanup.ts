import { readdir, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { authorize, systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { recordHeartbeat } from './heartbeat'

export const MAINTENANCE_CLEANUP_ACTOR = 'worker:maintenance.cleanup'
const RETENTION_MS = 30 * 86_400_000
const TEMP_RETENTION_MS = 86_400_000

/** I-10: temporales de render (`.tmp`) de más de un día en `documents/` y `documents/assets/`. */
async function removeStaleTemps(now: Date): Promise<number> {
  let removed = 0
  for (const dir of [
    path.join(env.FILES_DIR, 'documents'),
    path.join(env.FILES_DIR, 'documents', 'assets'),
  ]) {
    let names: string[]
    try {
      names = await readdir(dir)
    } catch {
      continue
    }
    for (const name of names.filter((n) => n.endsWith('.tmp'))) {
      const file = path.join(dir, name)
      const info = await stat(file).catch(() => null)
      if (info && now.getTime() - info.mtimeMs > TEMP_RETENTION_MS) {
        await rm(file, { force: true })
        removed += 1
      }
    }
  }
  return removed
}

/**
 * §8.3 / I-10: `IdempotencyRecord` se conserva 30 días; los latidos que nadie actualiza en 30 días
 * son de colas retiradas, y los temporales de render de más de un día.
 */
export async function runMaintenanceCleanup(
  now = new Date(),
): Promise<{ idempotency: number; heartbeats: number; renderTemps: number }> {
  authorize(systemCtx(MAINTENANCE_CLEANUP_ACTOR), 'system.cleanup')
  const cutoff = new Date(now.getTime() - RETENTION_MS)
  const idempotency = await prisma.idempotencyRecord.deleteMany({
    where: { createdAt: { lt: cutoff } },
  })
  const heartbeats = await prisma.workerHeartbeat.deleteMany({
    where: { lastRunAt: { lt: cutoff } },
  })
  const renderTemps = await removeStaleTemps(now)
  await recordHeartbeat(
    'maintenance.cleanup',
    true,
    `${idempotency.count}/${heartbeats.count}/${renderTemps}`,
  )
  return { idempotency: idempotency.count, heartbeats: heartbeats.count, renderTemps }
}
