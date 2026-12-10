import type { PrismaClient } from '@/generated/prisma/client'
import type { DocumentKind } from '@/generated/prisma/enums'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { Prisma, type Tx } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { FOLIO_SEQUENCE, formatFolio } from './domain/folio'
import type { DocumentSnapshot } from './domain/snapshot'
import { validateTemplateFiles } from './domain/template-format'

type Db = PrismaClient | Tx

export type ActiveTemplate = { id: string; version: number; layoutVersion: number }

export type IssueRow = {
  kind: DocumentKind
  eventId: string
  paymentId: string | null
  /** Solo en el recibo de una garantía sola (D-38). */
  guaranteeId?: string | null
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
  if (p.kind === 'RECEIPT') return `RECEIPT:${p.paymentId ?? p.guaranteeId}`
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
    const query = () =>
      tx.$queryRaw<{ id: string; version: number; layout_version: number }[]>`
        SELECT id, version, layout_version FROM document_templates
        WHERE active_kind = ${kind}::"DocumentKind" FOR SHARE`
    let rows = await query()
    // READ COMMITTED: si esperó a una publicación que movió `activeKind`, la fila ya no cumple el
    // filtro y vuelve vacía; una segunda lectura ve a la nueva activa.
    if (rows.length === 0) rows = await query()
    const row = rows[0]
    if (!row) {
      throw new AppError('TEMPLATE_MISSING', 'No hay plantilla activa para este documento', 500)
    }
    return { id: row.id, version: row.version, layoutVersion: row.layout_version }
  },

  /**
   * Publica una plantilla v2 (§4): versión `max + 1`, la anterior queda inactiva (no se borra) y la
   * nueva toma `activeKind`, todo en la `tx` del llamador.
   */
  async publishTemplate(
    tx: Tx,
    ctx: Ctx,
    p: { kind: DocumentKind; body: string; data: string },
  ): Promise<{ id: string; version: number }> {
    authorize(ctx, 'system.templates')
    assertArea(currentPlan().name, 'documents')
    const checked = validateTemplateFiles(p.kind, p.body, p.data)
    if (!checked.ok) {
      throw new AppError(
        'TEMPLATE_INVALID',
        `La plantilla no es válida: ${checked.errors.map((e) => e.message).join('; ')}`,
        400,
      )
    }
    const current = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM document_templates
      WHERE active_kind = ${p.kind}::"DocumentKind" FOR UPDATE`
    if (current[0]) {
      await tx.documentTemplate.update({
        where: { id: current[0].id },
        data: { isActive: false, activeKind: null },
      })
    }
    const max = await tx.documentTemplate.aggregate({
      where: { kind: p.kind },
      _max: { version: true },
    })
    const version = (max._max.version ?? 0) + 1
    const row = await tx.documentTemplate.create({
      data: {
        kind: p.kind,
        version,
        layoutVersion: 2,
        body: p.body,
        data: checked.data as unknown as Prisma.InputJsonValue,
        isActive: true,
        activeKind: p.kind,
      },
      select: { id: true },
    })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'document.template.publish',
      entity: 'DocumentTemplate',
      entityId: row.id,
      after: { kind: p.kind, version, layoutVersion: 2 },
    })
    return { id: row.id, version }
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
        guaranteeId: p.guaranteeId ?? null,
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
