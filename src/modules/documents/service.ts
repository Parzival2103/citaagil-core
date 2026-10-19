import type { DocumentKind } from '@/generated/prisma/enums'
import { Prisma, type Tx } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { FOLIO_SEQUENCE, formatFolio } from './domain/folio'
import type { DocumentSnapshot } from './domain/snapshot'

export type IssueRow = {
  kind: DocumentKind
  eventId: string
  paymentId: string | null
  issuedById: string
  issuedAt: Date
  snapshot: DocumentSnapshot
  supersedesId: string | null
  reason: string | null
}

function originalOf(p: IssueRow): string | null {
  if (p.supersedesId !== null) return null
  if (p.kind === 'RECEIPT') return `RECEIPT:${p.paymentId}`
  if (p.kind === 'CONTRACT') return `CONTRACT:${p.eventId}`
  return null
}

/** Único escritor de `issued_documents` (§8.2). Siempre con la `tx` del caso de uso. */
export const documentsService = {
  /** Fase 1: plantilla activa, folio de su secuencia y fila PENDING. El trabajo lo encola el caso de uso. */
  async insertIssued(tx: Tx, p: IssueRow): Promise<{ id: string; folio: string }> {
    const template = await tx.documentTemplate.findUnique({ where: { activeKind: p.kind } })
    if (!template) {
      throw new AppError('TEMPLATE_MISSING', 'No hay plantilla activa para este documento', 500)
    }
    const rows = await tx.$queryRaw<{ n: bigint }[]>`
      SELECT nextval(${FOLIO_SEQUENCE[p.kind]}::regclass) AS n`
    const n = rows[0]?.n
    if (n === undefined) throw new Error('nextval sin resultado')
    return tx.issuedDocument.create({
      data: {
        kind: p.kind,
        eventId: p.eventId,
        paymentId: p.paymentId,
        templateId: template.id,
        templateVersion: template.version,
        layoutVersion: template.layoutVersion,
        dataSnapshot: p.snapshot as unknown as Prisma.InputJsonValue,
        folio: formatFolio(p.kind, n),
        issuedAt: p.issuedAt,
        issuedById: p.issuedById,
        supersedesId: p.supersedesId,
        reason: p.reason,
        originalOf: originalOf(p),
      },
      select: { id: true, folio: true },
    })
  },
}
