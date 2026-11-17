import { randomUUID } from 'node:crypto'
import { mkdir, open, rename } from 'node:fs/promises'
import path from 'node:path'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { logger } from '@/lib/logger'
import { audit } from '@/modules/audit/service'
import { logoAssetPath } from '@/modules/documents/assets'
import { sha256 } from '@/modules/documents/domain/hash'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import type { LayoutInput } from '@/modules/documents/layouts'
import { renderIssued } from '@/modules/documents/render'
import { documentsService } from '@/modules/documents/service'

export const RENDER_ACTOR = 'worker:documents.render'
/** §8.3: retryLimit 3 → cuatro intentos; al cuarto fallo, FAILED con "Reintentar". */
export const MAX_RENDER_ATTEMPTS = 4

export type RenderOutcome = 'READY' | 'ALREADY_READY' | 'FAILED' | 'SKIPPED'
type Renderer = (input: LayoutInput) => Promise<Buffer>

export function pdfRelativePath(documentId: string): string {
  return path.join('documents', `${documentId}.pdf`)
}

/**
 * §8.2: `.tmp` → `fsync` → `rename` atómico. Un lector nunca ve un PDF a medias. El temporal es
 * único por intento: el worker y `cli render-pending` pueden generar el mismo documento a la vez, y
 * con un nombre fijo uno truncaría el temporal del otro antes del `rename`.
 */
export async function writeFileAtomically(target: string, bytes: Uint8Array): Promise<void> {
  await mkdir(path.dirname(target), { recursive: true })
  const tmp = `${target}.${randomUUID()}.tmp`
  const handle = await open(tmp, 'w')
  try {
    await handle.writeFile(bytes)
    await handle.sync()
  } finally {
    await handle.close()
  }
  await rename(tmp, target)
}

/**
 * §8.2 fase 2, fuera de toda transacción: render exclusivamente desde el snapshot, la plantilla
 * `(id, version)` y el layout congelado. Lanza en los intentos 1–3 para que pg-boss reintente.
 */
export async function renderDocument(
  ctx: Ctx,
  documentId: string,
  render: Renderer = renderIssued,
): Promise<RenderOutcome> {
  authorize(ctx, 'system.renderDocument')
  const doc = await prisma.issuedDocument.findUnique({
    where: { id: documentId },
    include: { template: { select: { body: true, data: true } } },
  })
  if (!doc) {
    logger.warn({ documentId }, 'documents.render: documento inexistente')
    return 'SKIPPED'
  }
  if (doc.renderStatus === 'READY') return 'ALREADY_READY'
  const claim = await documentsService.claimRenderAttempt(prisma, documentId)
  if (!claim) return 'ALREADY_READY'
  try {
    const snapshot = parseSnapshot(doc.dataSnapshot)
    const bytes = await render({
      kind: doc.kind,
      layoutVersion: doc.layoutVersion,
      snapshot,
      folio: doc.folio,
      templateBody: doc.template.body,
      templateData: doc.template.data,
      issuedAt: doc.issuedAt,
      logoPath: logoAssetPath(env.FILES_DIR, snapshot.company.logo),
    })
    const relative = pdfRelativePath(documentId)
    await writeFileAtomically(path.join(env.FILES_DIR, relative), bytes)
    const contentHash = sha256(bytes)
    await withTx(async (tx) => {
      const ready = await documentsService.markReady(tx, documentId, {
        pdfPath: relative,
        contentHash,
        readyAt: new Date(),
      })
      // Decisión 15: con la misma versión de la app el hash coincide; si no, queda la huella.
      if (ready && claim.previousHash !== null && claim.previousHash !== contentHash) {
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'document.rerender_hash_changed',
          entity: 'IssuedDocument',
          entityId: documentId,
          before: { contentHash: claim.previousHash },
          after: { contentHash },
        })
      }
    })
    return 'READY'
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const final = claim.attempts >= MAX_RENDER_ATTEMPTS
    await documentsService.recordRenderError(prisma, documentId, message, final)
    if (final) {
      logger.error(
        { err, documentId, folio: doc.folio },
        'documents.render: el PDF no se pudo generar',
      )
      return 'FAILED'
    }
    throw err
  }
}
