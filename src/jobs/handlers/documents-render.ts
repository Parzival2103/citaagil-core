import { systemCtx } from '@/lib/authz'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'

/** §8.3: un error en los intentos 1–3 sube a pg-boss, que reintenta con backoff. */
export async function runDocumentsRender(
  jobs: readonly { data: { documentId: string } }[],
): Promise<void> {
  const ctx = systemCtx(RENDER_ACTOR)
  for (const job of jobs) await renderDocument(ctx, job.data.documentId)
}
