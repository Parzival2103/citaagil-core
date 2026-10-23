import { queueHref } from '@/app/(app)/cobros/skip'
import { can, type Ctx } from '@/lib/authz'
import { formatShortDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import { reviewQueries } from '@/modules/payments/review-queries'
import type { HomePending } from './home-kpis'

/**
 * Solo P/A (decisión 5 de V6a): abonos por revisar y apartados vencidos con dinero solo en revisión.
 * Con un salón elegido, el enlace abre /cobros en ese mismo salón para que el N coincida.
 */
export async function loadHomePending(ctx: Ctx, venueId?: string): Promise<HomePending[]> {
  if (!can(ctx, 'payment.review')) return []
  const [count, stuck] = await Promise.all([
    reviewQueries.count(ctx, venueId),
    reviewQueries.holdsExpiredInReview(ctx, venueId),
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
  return items
}
