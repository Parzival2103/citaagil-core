import type { DocumentKind } from '@/generated/prisma/enums'
import { queueHref } from '@/app/(app)/cobros/skip'
import { can, type Ctx } from '@/lib/authz'
import { formatShortDate } from '@/lib/calendar-format'
import { ForbiddenError } from '@/lib/errors'
import { areaOn, currentPlan } from '@/lib/plan'
import type { LocalDate } from '@/lib/time'
import { commissionsQueries } from '@/modules/commissions/queries'
import { DOCUMENT_TITLE } from '@/modules/documents/domain/labels'
import { documentsQueries } from '@/modules/documents/queries'
import { guaranteesQueries } from '@/modules/guarantees/queries'
import { notificationsQueries } from '@/modules/notifications/queries'
import { paymentsQueries } from '@/modules/payments/queries'
import { reviewQueries } from '@/modules/payments/review-queries'
import type { HomePending } from './home-kpis'

type HomePendingEvent = {
  id: string
  customerName: string
  eventDate: LocalDate
}

type HomePendingDocument = {
  id: string
  kind: DocumentKind
  eventId: string
  customerName: string
  eventDate: LocalDate
}

/** Los tres avisos de V7, ya filtrados por quien llama. Listas vacías no agregan filas. */
export function describeHomePendings(input: {
  apartadosConAbono: readonly HomePendingEvent[]
  anticiposCortos: readonly HomePendingEvent[]
  documentosFallidos: readonly HomePendingDocument[]
}): HomePending[] {
  const person = (row: HomePendingEvent) =>
    `${row.customerName} · ${formatShortDate(row.eventDate)}`
  const personFields = (row: HomePendingEvent) => ({
    person: row.customerName,
    when: formatShortDate(row.eventDate),
  })
  return [
    ...input.apartadosConAbono.map((row) => ({
      id: `apartado-vencido:${row.id}`,
      title: 'Apartado vencido con abono',
      detail: person(row),
      ...personFields(row),
      href: `/eventos/${row.id}`,
      tone: 'danger' as const,
    })),
    ...input.anticiposCortos.map((row) => ({
      id: `anticipo-insuficiente:${row.id}`,
      title: 'Confirmado con anticipo insuficiente',
      detail: person(row),
      ...personFields(row),
      href: `/eventos/${row.id}`,
      tone: 'warning' as const,
    })),
    ...input.documentosFallidos.map((row) => ({
      id: `documento-fallido:${row.id}`,
      title: 'No se pudo generar',
      detail: `${DOCUMENT_TITLE[row.kind]} · ${row.customerName} · ${formatShortDate(row.eventDate)}`,
      person: row.customerName,
      when: formatShortDate(row.eventDate),
      context: DOCUMENT_TITLE[row.kind],
      href: `/eventos/${row.eventId}?tab=documentos`,
      tone: 'warning' as const,
    })),
  ]
}

/**
 * Solo P/A (decisión 5 de V6a): abonos y garantías por revisar, apartados vencidos con dinero solo
 * en revisión o con garantía, y garantías por devolver.
 * Con un salón elegido, el enlace abre /cobros en ese mismo salón para que el N coincida.
 */
export async function loadHomePending(ctx: Ctx, venueId?: string): Promise<HomePending[]> {
  if (!can(ctx, 'payment.review')) return []
  const plan = currentPlan().name
  const cobros = areaOn(plan, 'cobros')
  const [count, stuck, guaranteeHolds, toReturn, overBase, uncertain] = await Promise.all([
    cobros ? reviewQueries.count(ctx, venueId) : Promise.resolve(0),
    cobros ? reviewQueries.holdsExpiredInReview(ctx, venueId) : Promise.resolve([]),
    guaranteesQueries.expiredHoldsWithOnlyGuarantee(ctx, venueId),
    guaranteesQueries.pendingReturn(ctx, venueId),
    areaOn(plan, 'commissions') && can(ctx, 'commission.manage')
      ? commissionsQueries.countOverBaseEvents(ctx, venueId)
      : Promise.resolve(0),
    areaOn(plan, 'whatsapp') && can(ctx, 'message.manage')
      ? countUncertainOrZero(ctx)
      : Promise.resolve(0),
  ])
  const items: HomePending[] = []
  if (count > 0) {
    items.push({
      id: 'abonos-por-revisar',
      title: `Por revisar (${count})`,
      detail: 'Transferencias y depósitos esperando que los revises',
      href: queueHref(venueId ?? 'todos'),
      tone: 'warning',
    })
  }
  for (const event of stuck) {
    items.push({
      id: `apartado-en-revision:${event.eventId}`,
      title: 'Apartado vencido con abono en revisión',
      detail: `${event.customerName} · ${formatShortDate(event.eventDate as LocalDate)}`,
      person: event.customerName,
      when: formatShortDate(event.eventDate as LocalDate),
      href: `/eventos/${event.eventId}`,
      tone: 'danger',
    })
  }
  for (const event of guaranteeHolds) {
    const when = formatShortDate(event.eventDate as LocalDate)
    items.push({
      id: `apartado-con-garantia:${event.eventId}`,
      title: 'Apartado vencido con garantía',
      detail: `${event.customerName} · ${when}`,
      person: event.customerName,
      when,
      href: `/eventos/${event.eventId}?tab=pagos`,
      tone: 'danger',
    })
  }
  const oldest = toReturn[0]
  if (oldest) {
    const when = formatShortDate(oldest.eventDate as LocalDate)
    items.push({
      id: 'garantias-por-devolver',
      title: `Garantías por devolver (${toReturn.length})`,
      detail: `La más antigua: ${oldest.customerName} · ${when}`,
      href: `/eventos/${oldest.eventId}?tab=pagos`,
      tone: 'warning',
    })
  }
  if (overBase > 0) {
    items.push({
      id: 'comision-sobre-base',
      title: `Eventos con comisión sobre la base (${overBase})`,
      detail: 'El contratado bajó de lo ya comisionado.',
      href: '/comisiones',
      tone: 'warning',
    })
  }
  if (uncertain > 0) {
    items.push({
      id: 'mensajes-inciertos',
      title: `Mensajes inciertos (${uncertain})`,
      detail: 'No se sabe si el WhatsApp llegó.',
      href: '/mensajes?estado=inciertos',
      tone: 'warning',
    })
  }
  return items.concat(describeHomePendings(await collectHomePendings(ctx, venueId)))
}

async function collectHomePendings(ctx: Ctx, venueId?: string) {
  const plan = currentPlan().name
  const { apartadosConAbono, anticiposCortos } = await paymentsQueries.homeBalancePendings(
    ctx,
    venueId,
  )
  const documentosFallidos = areaOn(plan, 'documents')
    ? await documentsQueries.failedForHome(ctx, venueId)
    : []
  return {
    apartadosConAbono,
    anticiposCortos: areaOn(plan, 'cobros') ? anticiposCortos : [],
    documentosFallidos,
  }
}

async function countUncertainOrZero(ctx: Ctx): Promise<number> {
  try {
    return await notificationsQueries.countUncertain(ctx)
  } catch (e) {
    if (e instanceof ForbiddenError) return 0
    throw e
  }
}
