import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { receiptSnapshotSchema } from '@/modules/documents/domain/snapshot'
import { documentsService } from '@/modules/documents/service'
import { buildReceiptSnapshot } from './document-snapshot'

/** §8.3: un trabajo por documento (`singletonKey`), en la misma transacción (`fromPrisma`). */
export function enqueueRender(tx: Tx, documentId: string): Promise<string | null> {
  return enqueueInTx(tx, QUEUES.documentsRender, { documentId }, { singletonKey: documentId })
}

/**
 * §5.4 `registerPayment`: recibo del abono recién registrado. El llamador ya tiene el candado del
 * evento y la idempotencia de la operación madre. Decisión 5 de V4: se emite aunque el módulo
 * `documents` esté apagado.
 */
export async function issueReceiptInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; paymentId: string },
): Promise<{ documentId: string; folio: string }> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, 'document.issue')
  const issuedAt = new Date()
  const snapshot = receiptSnapshotSchema.parse(await buildReceiptSnapshot(tx, p, issuedAt))
  const doc = await documentsService.insertIssued(tx, {
    kind: 'RECEIPT',
    eventId: p.eventId,
    paymentId: p.paymentId,
    issuedById: ctx.actor.id,
    issuedAt,
    snapshot,
    supersedesId: null,
    reason: null,
  })
  await enqueueRender(tx, doc.id)
  // Entidad `IssuedDocument`: el historial del evento (entidad `Event`) no cambia.
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: 'document.issue',
    entity: 'IssuedDocument',
    entityId: doc.id,
    after: { kind: 'RECEIPT', folio: doc.folio, eventId: p.eventId, paymentId: p.paymentId },
  })
  return { documentId: doc.id, folio: doc.folio }
}
