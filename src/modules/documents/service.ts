import type { PrismaClient } from '@/generated/prisma/client'
import type { DocumentKind } from '@/generated/prisma/enums'
import { Prisma, type Tx } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { FOLIO_SEQUENCE, formatFolio } from './domain/folio'
import type { DocumentSnapshot } from './domain/snapshot'

type Db = PrismaClient | Tx

export type ActiveTemplate = { id: string; version: number; layoutVersion: number }

export type IssueRow = {
  kind: DocumentKind
  eventId: string
  paymentId: string | null
  issuedById: string
  issuedAt: Date
  snapshot: DocumentSnapshot
  /** La plantilla que `lockActiveTemplate` leyó antes de armar la foto. */
  template: ActiveTemplate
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
  /**
   * Plantilla activa con `FOR SHARE`: publicar otra (mover `activeKind`) espera a que esta
   * transacción termine, así la foto y la plantilla registrada no pueden discrepar.
   */
  async lockActiveTemplate(tx: Tx, kind: DocumentKind): Promise<ActiveTemplate> {
    const rows = await tx.$queryRaw<{ id: string; version: number; layout_version: number }[]>`
      SELECT id, version, layout_version FROM document_templates
      WHERE active_kind = ${kind}::"DocumentKind" FOR SHARE`
    const row = rows[0]
    if (!row) {
      throw new AppError('TEMPLATE_MISSING', 'No hay plantilla activa para este documento', 500)
    }
    return { id: row.id, version: row.version, layoutVersion: row.layout_version }
  },

  /** Fase 1: folio de su secuencia y fila PENDING. El trabajo lo encola el caso de uso. */
  async insertIssued(tx: Tx, p: IssueRow): Promise<{ id: string; folio: string }> {
    const template = p.template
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

  /** Cuenta un intento. `null` si ya está READY (otro intento ganó). */
  async claimRenderAttempt(
    db: Db,
    id: string,
  ): Promise<{ attempts: number; previousHash: string | null } | null> {
    const rows = await db.$queryRaw<{ render_attempts: number; content_hash: string | null }[]>`
      UPDATE issued_documents SET render_attempts = render_attempts + 1
      WHERE id = ${id} AND render_status IN ('PENDING', 'FAILED', 'MISSING')
      RETURNING render_attempts, content_hash`
    const row = rows[0]
    return row ? { attempts: row.render_attempts, previousHash: row.content_hash } : null
  },

  async markReady(
    db: Tx,
    id: string,
    p: { pdfPath: string; contentHash: string; readyAt: Date },
  ): Promise<boolean> {
    const r = await db.issuedDocument.updateMany({
      where: { id, renderStatus: { in: ['PENDING', 'FAILED', 'MISSING'] } },
      data: { renderStatus: 'READY', ...p, lastRenderError: null },
    })
    return r.count === 1
  },

  async recordRenderError(db: Db, id: string, message: string, final: boolean): Promise<void> {
    await db.issuedDocument.updateMany({
      where: { id, renderStatus: { in: ['PENDING', 'FAILED', 'MISSING'] } },
      data: {
        lastRenderError: message.slice(0, 500),
        ...(final ? { renderStatus: 'FAILED' as const } : {}),
      },
    })
  },

  /** §8.2 descarga: archivo faltante o alterado → MISSING y cuatro intentos nuevos. */
  async markMissing(db: Tx, id: string): Promise<boolean> {
    const r = await db.issuedDocument.updateMany({
      where: { id, renderStatus: 'READY' },
      data: { renderStatus: 'MISSING', renderAttempts: 0 },
    })
    return r.count === 1
  },

  /** "Reintentar" (§4.3): FAILED o MISSING → PENDING con cuatro intentos nuevos. */
  async resetForRetry(db: Tx, id: string): Promise<boolean> {
    const r = await db.issuedDocument.updateMany({
      where: { id, renderStatus: { in: ['FAILED', 'MISSING'] } },
      data: { renderStatus: 'PENDING', renderAttempts: 0, lastRenderError: null },
    })
    return r.count === 1
  },
}
