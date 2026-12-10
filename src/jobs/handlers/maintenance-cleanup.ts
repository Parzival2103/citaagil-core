import { readdir, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { authorize, systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { logger } from '@/lib/logger'
import { PROOFS_DIR, removeProofFile } from '@/modules/payments/proof-storage'
import { recordHeartbeat } from './heartbeat'

export const MAINTENANCE_CLEANUP_ACTOR = 'worker:maintenance.cleanup'
const RETENTION_MS = 30 * 86_400_000
const TEMP_RETENTION_MS = 86_400_000
const STAGED_PROOF_RETENTION_MS = 86_400_000

/** I-10: temporales (`.tmp`) de más de un día en `documents/`, `documents/assets/` y `proofs/`. */
async function removeStaleTemps(now: Date): Promise<number> {
  let removed = 0
  for (const dir of [
    path.join(env.FILES_DIR, 'documents'),
    path.join(env.FILES_DIR, 'documents', 'assets'),
    path.join(env.FILES_DIR, PROOFS_DIR),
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
 * Decisión 11 / I-10: un comprobante que nadie adjuntó en 24 h es un operativo eliminable. La fila se
 * borra primero y solo si se borró (no lo adjuntaron entretanto) se quita el archivo.
 */
async function removeStagedProofs(now: Date): Promise<number> {
  const stale = await prisma.paymentProof.findMany({
    where: {
      paymentId: null,
      guaranteeId: null,
      createdAt: { lt: new Date(now.getTime() - STAGED_PROOF_RETENTION_MS) },
    },
    select: { id: true, path: true },
  })
  let removed = 0
  for (const proof of stale) {
    const deleted = await prisma.paymentProof.deleteMany({
      where: { id: proof.id, paymentId: null, guaranteeId: null },
    })
    if (deleted.count !== 1) continue
    try {
      await removeProofFile(env.FILES_DIR, proof.path)
      removed += 1
    } catch (err) {
      // La fila ya no existe: el archivo queda huérfano, pero la corrida sigue y deja su latido.
      logger.warn(
        { err, proofId: proof.id, path: proof.path },
        'maintenance.cleanup: no se pudo borrar un comprobante en espera',
      )
    }
  }
  return removed
}

/**
 * §8.3 / I-10: `IdempotencyRecord` se conserva 30 días; los latidos que nadie actualiza en 30 días
 * son de colas retiradas, los temporales de render de más de un día y los comprobantes en espera de más de un día.
 */
export async function runMaintenanceCleanup(
  now = new Date(),
): Promise<{ idempotency: number; heartbeats: number; renderTemps: number; stagedProofs: number }> {
  authorize(systemCtx(MAINTENANCE_CLEANUP_ACTOR), 'system.cleanup')
  const cutoff = new Date(now.getTime() - RETENTION_MS)
  const idempotency = await prisma.idempotencyRecord.deleteMany({
    where: { createdAt: { lt: cutoff } },
  })
  const heartbeats = await prisma.workerHeartbeat.deleteMany({
    where: { lastRunAt: { lt: cutoff } },
  })
  const renderTemps = await removeStaleTemps(now)
  const stagedProofs = await removeStagedProofs(now)
  await recordHeartbeat(
    'maintenance.cleanup',
    true,
    `${idempotency.count}/${heartbeats.count}/${renderTemps}/${stagedProofs}`,
  )
  return {
    idempotency: idempotency.count,
    heartbeats: heartbeats.count,
    renderTemps,
    stagedProofs,
  }
}
