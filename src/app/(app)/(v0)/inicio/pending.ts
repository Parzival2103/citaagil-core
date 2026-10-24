import { queueHref } from '@/app/(app)/cobros/skip'
import { can, type Ctx } from '@/lib/authz'
import { formatShortDate } from '@/lib/calendar-format'
import { ForbiddenError } from '@/lib/errors'
import type { LocalDate } from '@/lib/time'
import { commissionsQueries } from '@/modules/commissions/queries'
import { notificationsQueries } from '@/modules/notifications/queries'
import { reviewQueries } from '@/modules/payments/review-queries'
import type { HomePending } from './home-kpis'

/**
 * Solo P/A (decisión 5 de V6a): abonos por revisar y apartados vencidos con dinero solo en revisión.
 * Con un salón elegido, el enlace abre /cobros en ese mismo salón para que el N coincida.
 */
export async function loadHomePending(ctx: Ctx, venueId?: string): Promise<HomePending[]> {
  if (!can(ctx, 'payment.review')) return []
  const [count, stuck, overBase, uncertain] = await Promise.all([
    reviewQueries.count(ctx, venueId),
    reviewQueries.holdsExpiredInReview(ctx, venueId),
    can(ctx, 'commission.manage')
      ? commissionsQueries.countOverBaseEvents(ctx, venueId)
      : Promise.resolve(0),
    can(ctx, 'message.manage')
      ? countUncertainOrZero(ctx)
      : Promise.resolve(0),
  ])
  const items: HomePending[] = []
  if (count > 0) {
    items.push({
      id: 'abonos-por-revisar',
      title: `Abonos por revisar (${count})`,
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
      href: `/eventos/${event.eventId}`,
      tone: 'danger',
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
  return items
}

async function countUncertainOrZero(ctx: Ctx): Promise<number> {
  try {
    return await notificationsQueries.countUncertain(ctx)
  } catch (e) {
    if (e instanceof ForbiddenError) return 0
    throw e
  }
}
