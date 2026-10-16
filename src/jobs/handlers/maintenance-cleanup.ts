import { authorize, systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { recordHeartbeat } from './heartbeat'

export const MAINTENANCE_CLEANUP_ACTOR = 'worker:maintenance.cleanup'
const RETENTION_MS = 30 * 86_400_000

/**
 * §8.3 / I-10: `IdempotencyRecord` se conserva 30 días; los latidos que nadie actualiza en 30 días
 * son de colas retiradas. Los temporales de render se suman en V4.
 */
export async function runMaintenanceCleanup(
  now = new Date(),
): Promise<{ idempotency: number; heartbeats: number }> {
  authorize(systemCtx(MAINTENANCE_CLEANUP_ACTOR), 'system.cleanup')
  const cutoff = new Date(now.getTime() - RETENTION_MS)
  const idempotency = await prisma.idempotencyRecord.deleteMany({
    where: { createdAt: { lt: cutoff } },
  })
  const heartbeats = await prisma.workerHeartbeat.deleteMany({
    where: { lastRunAt: { lt: cutoff } },
  })
  await recordHeartbeat('maintenance.cleanup', true, `${idempotency.count}/${heartbeats.count}`)
  return { idempotency: idempotency.count, heartbeats: heartbeats.count }
}
