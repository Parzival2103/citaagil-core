import { actorId, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Tx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import {
  issueDocumentSchema,
  reissueContractSchema,
  type IssueDocumentInput,
  type ReissueContractInput,
} from '@/modules/documents/schemas'
import { lockEventInScope } from '@/modules/events/lock'
import { parseInput } from '@/modules/scheduling/schemas'
import { assertDocumentsOn } from './document-access'
import { issueContractInTx, type IssuedRef } from './issue-document'

const notAllowed = (message: string) => new ConflictError('CONTRACT_NOT_ALLOWED_IN_STATE', message)

/** El contrato vigente: el último de la cadena, el que ningún otro sustituye. */
async function currentContract(tx: Tx, eventId: string) {
  return tx.issuedDocument.findFirst({
    where: { eventId, kind: 'CONTRACT', supersededBy: { is: null } },
    select: { id: true, folio: true, dataSnapshot: true },
  })
}

/** §4.3: P, A, V emiten la primera versión si falta, en confirmado o realizado. */
export async function issueContract(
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
        request: { eventId, kind: 'CONTRACT' },
      },
      async () => {
        if (locked.status !== 'CONFIRMED' && locked.status !== 'COMPLETED') {
          throw notAllowed('El contrato se emite cuando el evento está confirmado o realizado')
        }
        const existing = await tx.issuedDocument.findUnique({
          where: { originalOf: `CONTRACT:${eventId}` },
          select: { id: true },
        })
        if (existing) {
          throw new ConflictError(
            'CONTRACT_ALREADY_ISSUED',
            'Este evento ya tiene contrato. Para cambiarlo, emite una nueva versión.',
          )
        }
        return {
          ...(await issueContractInTx(tx, ctx, { eventId, supersedes: null, reason: null })),
          eventId,
        }
      },
    )
    return data
  })
}

/** §4.3 / CA-6: P/A, solo en confirmado, con motivo. Sustituye al vigente con folio nuevo. */
export async function reissueContract(
  ctx: Ctx,
  eventId: string,
  raw: ReissueContractInput,
): Promise<IssuedRef & { eventId: string }> {
  authorize(ctx, 'document.reissue')
  const input = parseInput(reissueContractSchema, raw)
  await assertDocumentsOn()
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'document.reissue',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, reason: input.reason },
      },
      async () => {
        if (locked.status !== 'CONFIRMED') {
          throw notAllowed('Una nueva versión del contrato solo se emite con el evento confirmado')
        }
        const current = await currentContract(tx, eventId)
        if (!current) {
          throw new ConflictError(
            'CONTRACT_NOT_ISSUED',
            'Este evento aún no tiene contrato. Emítelo primero.',
          )
        }
        const ref = await issueContractInTx(tx, ctx, {
          eventId,
          supersedes: {
            id: current.id,
            folio: current.folio,
            issuedAtLocal: parseSnapshot(current.dataSnapshot).issuedAtLocal,
          },
          reason: input.reason,
        })
        return { ...ref, eventId }
      },
    )
    return data
  })
}
