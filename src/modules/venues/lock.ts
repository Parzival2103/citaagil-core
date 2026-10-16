import type { Tx } from '@/lib/db'

/**
 * Orden global de candados: `events` → `venues`. Apartar y reprogramar toman el salón `share`
 * (muchos a la vez); archivar o cambiar de modo lo toman `update` y así ven todo apartado ya
 * commiteado y bloquean los nuevos hasta terminar.
 */
export async function lockVenue(tx: Tx, venueId: string, mode: 'share' | 'update'): Promise<void> {
  if (mode === 'share') {
    await tx.$queryRaw`SELECT id FROM venues WHERE id = ${venueId} FOR SHARE`
  } else {
    await tx.$queryRaw`SELECT id FROM venues WHERE id = ${venueId} FOR UPDATE`
  }
}
