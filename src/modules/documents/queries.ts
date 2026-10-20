import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import type { DocumentKind } from '@/generated/prisma/enums'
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
}

export const documentsQueries = {
  /** Recibo por pago para la pestaña Pagos, con el alcance del salón del evento (CA-1). */
  async receiptsForEvent(ctx: Ctx, eventId: string): Promise<Map<string, ReceiptRow>> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({ where: { id: eventId }, select: { venueId: true } })
    if (!event) throw new NotFoundError('Evento')
    authorize(ctx, 'venue.read', event.venueId)
    const rows = await prisma.issuedDocument.findMany({
      where: { eventId, kind: 'RECEIPT' },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, folio: true, renderStatus: true, paymentId: true },
    })
    const out = new Map<string, ReceiptRow>()
    // Orden de emisión: si V6 emite una versión nueva del recibo, la última gana.
    for (const r of rows) {
      if (r.paymentId) out.set(r.paymentId, { id: r.id, folio: r.folio, renderStatus: r.renderStatus })
    }
    return out
  },

  /** Pestaña Documentos: todo lo emitido del evento, en orden de emisión, con alcance (CA-1). */
  async forEvent(ctx: Ctx, eventId: string): Promise<DocumentRow[]> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({ where: { id: eventId }, select: { venueId: true } })
    if (!event) throw new NotFoundError('Evento')
    authorize(ctx, 'venue.read', event.venueId)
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
        supersededBy: { select: { folio: true } },
      },
    })
    return rows.map(({ supersededBy, ...r }) => ({ ...r, supersededByFolio: supersededBy?.folio ?? null }))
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
}
