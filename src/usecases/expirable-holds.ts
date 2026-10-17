import { paymentsQueries } from '@/modules/payments/queries'

/**
 * D-14 (decisión 2 de V3): de una lista de apartados vencidos, solo los que no tienen dinero neto
 * recibido. Vive aquí porque `scheduling` no puede importar `payments`. `expireHoldIfDue` lo vuelve
 * a comprobar bajo el candado.
 */
export async function withoutCollected(eventIds: string[]): Promise<string[]> {
  const collected = await paymentsQueries.collectedByEvents(eventIds)
  return eventIds.filter((id) => (collected.get(id) ?? 0n) === 0n)
}
