import { guaranteesQueries } from '@/modules/guarantees/queries'
import { paymentsQueries } from '@/modules/payments/queries'

/**
 * D-14 (decisión 2 de V3) y V6a (decisión 5): de una lista de apartados vencidos, solo los que no
 * tienen dinero neto recibido, abonos en revisión ni garantía en juego (D-38). Vive aquí porque `scheduling` no puede importar
 * `payments`. `expireHoldIfDue` lo vuelve a comprobar bajo el candado.
 */
export async function withoutMoneyInPlay(eventIds: string[]): Promise<string[]> {
  const [collected, inReview, guaranteed] = await Promise.all([
    paymentsQueries.collectedByEvents(eventIds),
    paymentsQueries.inReviewByEvents(eventIds),
    guaranteesQueries.eventsInPlay(eventIds),
  ])
  return eventIds.filter(
    (id) =>
      (collected.get(id) ?? 0n) === 0n && (inReview.get(id) ?? 0n) === 0n && !guaranteed.has(id),
  )
}
