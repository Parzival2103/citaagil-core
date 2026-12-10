import type { DocumentKind } from '@/generated/prisma/enums'
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { areaOn, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import {
  contractSnapshotSchema,
  receiptSnapshotSchema,
  statementSnapshotSchema,
  type DocumentSnapshot,
} from '@/modules/documents/domain/snapshot'
import { documentsService, type ActiveTemplate } from '@/modules/documents/service'
import type { ReviewStatusName } from '@/modules/payments/domain/review'
import {
  buildContractSnapshot,
  buildGuaranteeReceiptSnapshot,
  buildReceiptSnapshot,
  buildStatementSnapshot,
  snapshotVersionOf,
} from './document-snapshot'

export type IssuedRef = { documentId: string; folio: string }

/** §8.3: un trabajo por documento (`singletonKey`), en la misma transacción (`fromPrisma`). */
export function enqueueRender(tx: Tx, documentId: string): Promise<string | null> {
  return enqueueInTx(tx, QUEUES.documentsRender, { documentId }, { singletonKey: documentId })
}

/** Emite solo una persona con `document.issue` (CA-23: el sistema no emite). */
function issuerId(ctx: Ctx): string {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, 'document.issue')
  return ctx.actor.id
}

/** §5.4 `issueDocument` fase 1. El llamador ya tiene el candado del evento. */
async function issueInTx(
  tx: Tx,
  ctx: Ctx,
  p: {
    kind: DocumentKind
    eventId: string
    paymentId: string | null
    guaranteeId?: string
    snapshot: DocumentSnapshot
    template: ActiveTemplate
    supersedesId: string | null
    reason: string | null
    issuedAt: Date
  },
): Promise<IssuedRef> {
  const doc = await documentsService.insertIssued(tx, { ...p, issuedById: issuerId(ctx) })
  await enqueueRender(tx, doc.id)
  // Entidad `IssuedDocument`: el historial del evento (entidad `Event`) no cambia.
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: 'document.issue',
    entity: 'IssuedDocument',
    entityId: doc.id,
    after: {
      kind: p.kind,
      folio: doc.folio,
      eventId: p.eventId,
      paymentId: p.paymentId,
      ...(p.guaranteeId ? { guaranteeId: p.guaranteeId } : {}),
      supersedesId: p.supersedesId,
    },
    ...(p.reason ? { reason: p.reason } : {}),
  })
  return { documentId: doc.id, folio: doc.folio }
}

/** §5.4 `registerPayment`: recibo del abono. Sin el área de documentos (Starter) no se emite. */
export async function issueReceiptInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; paymentId: string; reviewStatus: ReviewStatusName },
): Promise<IssuedRef | null> {
  if (!areaOn(currentPlan().name, 'documents')) return null
  issuerId(ctx)
  const issuedAt = new Date()
  const template = await documentsService.lockActiveTemplate(tx, 'RECEIPT')
  const snapshot = receiptSnapshotSchema.parse(
    await buildReceiptSnapshot(tx, p, issuedAt, snapshotVersionOf(template.layoutVersion)),
  )
  return issueInTx(tx, ctx, {
    kind: 'RECEIPT',
    eventId: p.eventId,
    paymentId: p.paymentId,
    snapshot,
    template,
    supersedesId: null,
    reason: null,
    issuedAt,
  })
}

/**
 * D-27 / decisión 15 de V6a: al aceptar o rechazar se emite un recibo nuevo (folio nuevo) que
 * sustituye al vigente de ese abono; el original queda como versión anterior y sigue descargable.
 * El motivo del rechazo es interno y no entra al snapshot: el PDF puede llegar al cliente.
 */
export async function reissueReceiptInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; paymentId: string; reviewStatus: 'ACCEPTED' | 'REJECTED' },
): Promise<IssuedRef | null> {
  if (!areaOn(currentPlan().name, 'documents')) return null
  issuerId(ctx)
  const current = await tx.issuedDocument.findFirst({
    where: { paymentId: p.paymentId, kind: 'RECEIPT', supersededBy: { is: null } },
    orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
    select: { id: true },
  })
  const issuedAt = new Date()
  const template = await documentsService.lockActiveTemplate(tx, 'RECEIPT')
  const snapshot = receiptSnapshotSchema.parse(
    await buildReceiptSnapshot(tx, p, issuedAt, snapshotVersionOf(template.layoutVersion)),
  )
  return issueInTx(tx, ctx, {
    kind: 'RECEIPT',
    eventId: p.eventId,
    paymentId: p.paymentId,
    snapshot,
    template,
    supersedesId: current?.id ?? null,
    reason: null,
    issuedAt,
  })
}

/** D-38: recibo propio de una garantía sola. Sin el área de documentos no se emite. */
async function guaranteeReceipt(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; guaranteeId: string; reviewStatus: ReviewStatusName },
  supersedesId: string | null,
): Promise<IssuedRef> {
  const issuedAt = new Date()
  const template = await documentsService.lockActiveTemplate(tx, 'RECEIPT')
  const snapshot = receiptSnapshotSchema.parse(
    await buildGuaranteeReceiptSnapshot(tx, p, issuedAt, snapshotVersionOf(template.layoutVersion)),
  )
  return issueInTx(tx, ctx, {
    kind: 'RECEIPT',
    eventId: p.eventId,
    paymentId: null,
    guaranteeId: p.guaranteeId,
    snapshot,
    template,
    supersedesId,
    reason: null,
    issuedAt,
  })
}

export async function issueGuaranteeReceiptInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; guaranteeId: string; reviewStatus: ReviewStatusName },
): Promise<IssuedRef | null> {
  if (!areaOn(currentPlan().name, 'documents')) return null
  return guaranteeReceipt(tx, ctx, p, null)
}

/** Al aceptar o rechazar sale otro recibo que sustituye al vigente (D-27). */
export async function reissueGuaranteeReceiptInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; guaranteeId: string; reviewStatus: 'ACCEPTED' | 'REJECTED' },
): Promise<IssuedRef | null> {
  if (!areaOn(currentPlan().name, 'documents')) return null
  const current = await tx.issuedDocument.findFirst({
    where: { guaranteeId: p.guaranteeId, kind: 'RECEIPT', supersededBy: { is: null } },
    orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
    select: { id: true },
  })
  return guaranteeReceipt(tx, ctx, p, current?.id ?? null)
}

/** Contrato original (`supersedes` nulo) o versión nueva que sustituye al vigente (decisión 10). */
export async function issueContractInTx(
  tx: Tx,
  ctx: Ctx,
  p: {
    eventId: string
    supersedes: { id: string; folio: string; issuedAtLocal: string } | null
    reason: string | null
  },
): Promise<IssuedRef> {
  issuerId(ctx)
  const issuedAt = new Date()
  const template = await documentsService.lockActiveTemplate(tx, 'CONTRACT')
  const snapshot = contractSnapshotSchema.parse(
    await buildContractSnapshot(
      tx,
      {
        eventId: p.eventId,
        supersedes: p.supersedes
          ? { folio: p.supersedes.folio, issuedAtLocal: p.supersedes.issuedAtLocal }
          : null,
      },
      issuedAt,
      snapshotVersionOf(template.layoutVersion),
    ),
  )
  return issueInTx(tx, ctx, {
    kind: 'CONTRACT',
    eventId: p.eventId,
    paymentId: null,
    snapshot,
    template,
    supersedesId: p.supersedes?.id ?? null,
    reason: p.reason,
    issuedAt,
  })
}

export async function issueStatementInTx(tx: Tx, ctx: Ctx, eventId: string): Promise<IssuedRef> {
  issuerId(ctx)
  const issuedAt = new Date()
  const template = await documentsService.lockActiveTemplate(tx, 'STATEMENT')
  const snapshot = statementSnapshotSchema.parse(
    await buildStatementSnapshot(tx, eventId, issuedAt, snapshotVersionOf(template.layoutVersion)),
  )
  return issueInTx(tx, ctx, {
    kind: 'STATEMENT',
    eventId,
    paymentId: null,
    snapshot,
    template,
    supersedesId: null,
    reason: null,
    issuedAt,
  })
}

/**
 * O-02 (decisión 3 de V4): al quedar CONFIRMED, si `autoIssueContract` está encendido y el evento no
 * tiene contrato original. Bajo el candado del evento: dos confirmaciones no pueden ocurrir, y
 * `original_of` único es la última línea. Sin el área de documentos (Starter) no se emite.
 */
export async function autoIssueContractInTx(
  tx: Tx,
  ctx: Ctx,
  eventId: string,
): Promise<IssuedRef | null> {
  if (!areaOn(currentPlan().name, 'documents')) return null
  const settings = await tx.settings.findUniqueOrThrow({
    where: { id: 1 },
    select: { autoIssueContract: true },
  })
  if (!settings.autoIssueContract) return null
  const existing = await tx.issuedDocument.findUnique({
    where: { originalOf: `CONTRACT:${eventId}` },
    select: { id: true },
  })
  if (existing) return null
  return issueContractInTx(tx, ctx, { eventId, supersedes: null, reason: null })
}
