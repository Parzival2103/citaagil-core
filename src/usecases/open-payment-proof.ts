import { authorize, type Ctx } from '@/lib/authz'
import { eventVisibility } from '@/modules/events/visibility'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { AppError, NotFoundError } from '@/lib/errors'
import { assertArea, currentPlan } from '@/lib/plan'
import { sha256 } from '@/modules/documents/domain/hash'
import { readProofFile } from '@/modules/payments/proof-storage'

export type ProofDownload = {
  bytes: Buffer
  contentType: 'image/jpeg' | 'application/pdf'
  filename: string
}

/**
 * Decisión 14 y T-4: lo ve quien ya ve los pagos del evento (`venue.read` en su salón). Fuera de
 * alcance responde igual que un id inexistente (D-20). Verifica el hash: un archivo alterado no se sirve.
 */
export async function openPaymentProof(ctx: Ctx, paymentId: string): Promise<ProofDownload> {
  authorize(ctx, 'venue.read')
  assertArea(currentPlan().name, 'cobros')
  const proof = await prisma.paymentProof.findUnique({
    where: { paymentId },
    select: {
      kind: true,
      path: true,
      contentHash: true,
      payment: { select: { event: { select: { venueId: true, sellerId: true } } } },
    },
  })
  if (!proof?.payment || eventVisibility(ctx, proof.payment.event) !== 'full') {
    throw new NotFoundError('Comprobante')
  }
  return serveProof(proof, paymentId)
}

/** Lee el archivo, comprueba el hash y le pone nombre. El permiso ya lo revisó quien llama. */
export async function serveProof(
  proof: { kind: 'IMAGE' | 'PDF'; path: string; contentHash: string },
  id: string,
): Promise<ProofDownload> {
  const bytes = await readProofFile(env.FILES_DIR, proof.path)
  if (!bytes) {
    throw new AppError('PROOF_MISSING', 'El archivo del comprobante no está disponible', 404)
  }
  if (sha256(bytes) !== proof.contentHash) {
    throw new AppError(
      'PROOF_ALTERED',
      'El archivo del comprobante no coincide con el registrado',
      409,
    )
  }
  const pdf = proof.kind === 'PDF'
  return {
    bytes,
    contentType: pdf ? 'application/pdf' : 'image/jpeg',
    filename: `comprobante-${id}.${pdf ? 'pdf' : 'jpg'}`,
  }
}
