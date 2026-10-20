import { actorId, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { issueDocumentSchema, type IssueDocumentInput } from '@/modules/documents/schemas'
import { lockEventInScope } from '@/modules/events/lock'
import { parseInput } from '@/modules/scheduling/schemas'
import { assertDocumentsOn } from './document-access'
import { issueStatementInTx, type IssuedRef } from './issue-document'

/** §8.2 / decisión 11 de V4: un documento nuevo por solicitud; la misma clave devuelve el mismo. */
export async function issueStatement(
  ctx: Ctx,
  eventId: string,
  raw: IssueDocumentInput,
): Promise<IssuedRef & { eventId: string }> {
  authorize(ctx, 'document.issue')
  const input = parseInput(issueDocumentSchema, raw)
  await assertDocumentsOn()
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'document.issue',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, kind: 'STATEMENT' },
      },
      async () => {
        if (locked.status === 'DRAFT') {
          throw new ConflictError(
            'STATEMENT_NOT_ALLOWED_IN_STATE',
            'Agrega el precio del evento antes de emitir el estado de cuenta',
          )
        }
        return { ...(await issueStatementInTx(tx, ctx, eventId)), eventId }
      },
    )
    return data
  })
}
