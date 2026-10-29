import { randomUUID } from 'node:crypto'
import { authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { assertArea, currentPlan } from '@/lib/plan'
import { sha256 } from '@/modules/documents/domain/hash'
import { assertProofBytes } from '@/modules/payments/domain/proof-file'
import { compactProofImage } from '@/modules/payments/proof-image'
import { removeProofFile, writeProofFile } from '@/modules/payments/proof-storage'
import { paymentsService } from '@/modules/payments/service'

export type StagedProof = { proofId: string; kind: 'IMAGE' | 'PDF'; bytes: number }

/**
 * Decisión 11, paso 1: valida, compacta y deja el comprobante **en espera** (sin abono). Si algo
 * falla no queda nada: el archivo se escribe antes que la fila y se borra si la fila no entra.
 * `registerPayment` lo adjunta en su transacción; `maintenance.cleanup` borra los que nadie usó.
 */
export async function stagePaymentProof(ctx: Ctx, input: Uint8Array): Promise<StagedProof> {
  authorize(ctx, 'payment.register')
  assertArea(currentPlan().name, 'cobros')
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const kind = assertProofBytes(input)
  const stored = kind === 'IMAGE' ? await compactProofImage(input) : input
  const id = randomUUID()
  const relativePath = await writeProofFile(
    env.FILES_DIR,
    id,
    kind === 'IMAGE' ? 'jpg' : 'pdf',
    stored,
  )
  try {
    await paymentsService.stageProof(prisma, {
      id,
      kind,
      path: relativePath,
      contentHash: sha256(stored),
      bytes: stored.byteLength,
      uploadedById: ctx.actor.id,
    })
  } catch (error) {
    await removeProofFile(env.FILES_DIR, relativePath)
    throw error
  }
  return { proofId: id, kind, bytes: stored.byteLength }
}
