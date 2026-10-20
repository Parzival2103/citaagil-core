import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import type { RenderStatusName } from './domain/labels'

export type ReceiptRow = { id: string; folio: string; renderStatus: RenderStatusName }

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
