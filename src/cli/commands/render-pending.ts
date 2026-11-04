import { systemCtx } from '@/lib/authz'
import { logger } from '@/lib/logger'
import { documentsQueries } from '@/modules/documents/queries'
import { renderDocument } from '@/usecases/render-document'

/** Operación: genera los PDF que esperan (PENDING o MISSING), por ejemplo tras un worker caído. */
export async function renderPending(p: {
  operator: string
}): Promise<{ ready: number; failed: number }> {
  const ctx = systemCtx('cli:render-pending', p.operator)
  let ready = 0
  let failed = 0
  for (const id of await documentsQueries.pendingRenderIds()) {
    try {
      const outcome = await renderDocument(ctx, id)
      if (outcome === 'READY') ready += 1
      if (outcome === 'FAILED') failed += 1
    } catch (err) {
      failed += 1
      logger.error({ err, documentId: id }, 'render-pending: intento fallido')
    }
  }
  return { ready, failed }
}
