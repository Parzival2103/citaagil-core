import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { assertArea, currentPlan } from '@/lib/plan'
import { eventVisibility } from '@/modules/events/visibility'
import { openPaymentProof, serveProof, type ProofDownload } from './open-payment-proof'

/** Mismas reglas que el comprobante de un abono. La que entró con un abono comparte el suyo. */
export async function openGuaranteeProof(ctx: Ctx, guaranteeId: string): Promise<ProofDownload> {
  authorize(ctx, 'venue.read')
  assertArea(currentPlan().name, 'cobros')
  const guarantee = await prisma.damageGuarantee.findUnique({
    where: { id: guaranteeId },
    select: {
      paymentId: true,
      proof: { select: { kind: true, path: true, contentHash: true } },
      event: { select: { venueId: true, sellerId: true } },
    },
  })
  if (!guarantee || eventVisibility(ctx, guarantee.event) !== 'full') {
    throw new NotFoundError('Comprobante')
  }
  if (guarantee.paymentId) return openPaymentProof(ctx, guarantee.paymentId)
  if (!guarantee.proof) throw new NotFoundError('Comprobante')
  return serveProof(guarantee.proof, guaranteeId)
}
