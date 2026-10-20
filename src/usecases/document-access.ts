import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { actorId, actorLabel, authorize, inScope, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { logger } from '@/lib/logger'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { assertModule } from '@/modules/appearance/service'
import { audit } from '@/modules/audit/service'
import { sha256 } from '@/modules/documents/domain/hash'
import { DOCUMENT_TITLE } from '@/modules/documents/domain/labels'
import { documentsService } from '@/modules/documents/service'
import { lockEventInScope } from '@/modules/events/lock'
import { enqueueRender } from './issue-document'

export type DocumentDownload =
  | { kind: 'file'; bytes: Buffer; filename: string }
  | { kind: 'generating' | 'regenerating' | 'failed' }

/** Decisión 5 de V4: módulo apagado → la descarga y el reintento se rechazan; la emisión sigue. */
export async function assertDocumentsOn(): Promise<void> {
  const row = await prisma.settings.findUniqueOrThrow({
    where: { id: 1 },
    select: { enabledModules: true },
  })
  assertModule(parseEnabledModules(row.enabledModules), 'documents')
}

async function markMissing(ctx: Ctx, documentId: string, reason: string): Promise<void> {
  await withTx(async (tx) => {
    if (!(await documentsService.markMissing(tx, documentId))) return
    await enqueueRender(tx, documentId)
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'document.missing',
      entity: 'IssuedDocument',
      entityId: documentId,
      reason,
    })
  })
}

/**
 * §8.2 Descarga: solo READY, con el alcance del salón del evento (CA-1). Archivo faltante o con otro
 * hash → MISSING y render nuevo desde el snapshot (mismo contenido, mismo folio).
 */
export async function openDocument(ctx: Ctx, documentId: string): Promise<DocumentDownload> {
  authorize(ctx, 'venue.read')
  await assertDocumentsOn()
  const doc = await prisma.issuedDocument.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      kind: true,
      folio: true,
      renderStatus: true,
      pdfPath: true,
      contentHash: true,
      event: { select: { venueId: true } },
    },
  })
  // D-20: fuera de alcance responde igual que un id inexistente; no revela que el documento existe.
  if (!doc || !inScope(ctx, doc.event.venueId)) throw new NotFoundError('Documento')
  if (doc.renderStatus === 'PENDING') return { kind: 'generating' }
  if (doc.renderStatus === 'MISSING') return { kind: 'regenerating' }
  if (doc.renderStatus === 'FAILED' || !doc.pdfPath || !doc.contentHash) return { kind: 'failed' }
  let bytes: Buffer
  try {
    bytes = await readFile(path.join(env.FILES_DIR, doc.pdfPath))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
    await markMissing(ctx, doc.id, 'archivo faltante')
    return { kind: 'regenerating' }
  }
  if (sha256(bytes) !== doc.contentHash) {
    // §10 Observabilidad: alerta de archivo alterado (el webhook llega en V9).
    logger.error({ documentId: doc.id, folio: doc.folio }, 'documento alterado: el hash no coincide')
    await markMissing(ctx, doc.id, 'hash distinto')
    return { kind: 'regenerating' }
  }
  return { kind: 'file', bytes, filename: `${DOCUMENT_TITLE[doc.kind]} ${doc.folio}.pdf` }
}

/** §4.3 "Reintentar render de PDF fallido": P, A, V en alcance. Idempotente por estado. */
export async function retryRender(
  ctx: Ctx,
  documentId: string,
): Promise<{ documentId: string; eventId: string; requeued: boolean }> {
  authorize(ctx, 'document.issue')
  await assertDocumentsOn()
  const doc = await prisma.issuedDocument.findUnique({
    where: { id: documentId },
    select: { eventId: true, folio: true, event: { select: { venueId: true } } },
  })
  // D-20: igual que en la descarga. Bajo el candado se vuelve a comprobar el alcance (§4.1).
  if (!doc || !inScope(ctx, doc.event.venueId)) throw new NotFoundError('Documento')
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, doc.eventId)
    const requeued = await documentsService.resetForRetry(tx, documentId)
    if (requeued) {
      await enqueueRender(tx, documentId)
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'document.retry',
        entity: 'IssuedDocument',
        entityId: documentId,
        after: { folio: doc.folio },
      })
    }
    return { documentId, eventId: doc.eventId, requeued }
  })
}
