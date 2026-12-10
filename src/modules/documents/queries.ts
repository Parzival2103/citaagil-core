import { authorize, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { eventVisibility } from '@/modules/events/visibility'
import type { DocumentKind } from '@/generated/prisma/enums'
import type { LocalDate } from '@/lib/time'
import type { RenderStatusName } from './domain/labels'

export type ReceiptRow = { id: string; folio: string; renderStatus: RenderStatusName }

export type DocumentRow = {
  id: string
  kind: DocumentKind
  folio: string
  renderStatus: RenderStatusName
  issuedAt: Date
  reason: string | null
  supersededByFolio: string | null
  paymentId: string | null
  guaranteeId: string | null
}

export type FailedHomeDocument = {
  id: string
  kind: DocumentKind
  eventId: string
  customerName: string
  eventDate: LocalDate
}

function eventScope(ctx: Ctx, venueId: string | undefined) {
  const scope = scopeFilter(ctx)
  if (!venueId) return scope
  if (ctx.venueIds === 'ALL') return { venueId }
  return { venueId: { in: ctx.venueIds.filter((id) => id === venueId) } }
}

export const documentsQueries = {
  /** Recibo por pago (o por garantía sola) para la pestaña Pagos, con el alcance del salón del evento (CA-1). */
  async receiptsForEvent(ctx: Ctx, eventId: string): Promise<Map<string, ReceiptRow>> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { venueId: true },
    })
    if (!event) throw new NotFoundError('Evento')
    authorize(ctx, 'venue.read', event.venueId)
    const rows = await prisma.issuedDocument.findMany({
      where: { eventId, kind: 'RECEIPT' },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, folio: true, renderStatus: true, paymentId: true, guaranteeId: true },
    })
    const out = new Map<string, ReceiptRow>()
    // Orden de emisión: si V6 emite una versión nueva del recibo, la última gana.
    for (const r of rows) {
      // Clave: el abono o, si la garantía entró sola, la garantía.
      const owner = r.paymentId ?? r.guaranteeId
      if (owner) out.set(owner, { id: r.id, folio: r.folio, renderStatus: r.renderStatus })
    }
    return out
  },

  /** Pestaña Documentos: todo lo emitido del evento, en orden de emisión, con alcance (CA-1). */
  async forEvent(ctx: Ctx, eventId: string): Promise<DocumentRow[]> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { venueId: true, sellerId: true },
    })
    if (!event) throw new NotFoundError('Evento')
    const access = eventVisibility(ctx, event)
    if (access === 'none') throw new ForbiddenError('Este salón está fuera de tu alcance')
    if (access === 'row') throw new ForbiddenError()
    const rows = await prisma.issuedDocument.findMany({
      where: { eventId },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        kind: true,
        folio: true,
        renderStatus: true,
        issuedAt: true,
        reason: true,
        paymentId: true,
        guaranteeId: true,
        supersededBy: { select: { folio: true } },
      },
    })
    return rows.map(({ supersededBy, ...r }) => ({
      ...r,
      supersededByFolio: supersededBy?.folio ?? null,
    }))
  },

  /** Interna (CLI `render-pending`): documentos que esperan render. */
  async pendingRenderIds(): Promise<string[]> {
    const rows = await prisma.issuedDocument.findMany({
      where: { renderStatus: { in: ['PENDING', 'MISSING'] } },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    })
    return rows.map((r) => r.id)
  },

  /** Inicio: documentos FAILED del alcance, del más antiguo al más nuevo. */
  async failedForHome(ctx: Ctx, venueId?: string): Promise<FailedHomeDocument[]> {
    authorize(ctx, 'payment.review', venueId)
    const rows = await prisma.issuedDocument.findMany({
      where: { renderStatus: 'FAILED', event: eventScope(ctx, venueId) },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        kind: true,
        event: {
          select: { id: true, eventDate: true, customer: { select: { name: true } } },
        },
      },
    })
    return rows.map((doc) => ({
      id: doc.id,
      kind: doc.kind,
      eventId: doc.event.id,
      customerName: doc.event.customer.name,
      eventDate: doc.event.eventDate,
    }))
  },

  /** Plantilla activa de cada tipo (CLI `templates status`). */
  async templateStatus(): Promise<
    { kind: DocumentKind; version: number; layoutVersion: number; at: Date }[]
  > {
    const rows = await prisma.documentTemplate.findMany({
      where: { activeKind: { not: null } },
      orderBy: { kind: 'asc' },
      select: { kind: true, version: true, layoutVersion: true, createdAt: true },
    })
    return rows.map((r) => ({
      kind: r.kind,
      version: r.version,
      layoutVersion: r.layoutVersion,
      at: r.createdAt,
    }))
  },

  /** Texto y datos de la plantilla activa (CLI `templates export`). `null` si no hay. */
  async activeTemplate(
    kind: DocumentKind,
  ): Promise<{ body: string; data: unknown; layoutVersion: number; version: number } | null> {
    const row = await prisma.documentTemplate.findFirst({
      where: { activeKind: kind },
      select: { body: true, data: true, layoutVersion: true, version: true },
    })
    return row
  },
}
