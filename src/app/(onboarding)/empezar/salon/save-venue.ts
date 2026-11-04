import type { Ctx } from '@/lib/authz'
import type { VenueInput } from '@/modules/venues/schemas'
import { venuesQueries } from '@/modules/venues/queries'
import { venuesService } from '@/modules/venues/service'

/** Crea el primer salón o edita el activo más antiguo; nunca duplica al volver con «Atrás». */
export async function saveVenueStep(ctx: Ctx, input: VenueInput): Promise<void> {
  const existing = await venuesQueries.firstActive(ctx)
  if (existing) await venuesService.update(ctx, existing.id, input)
  else await venuesService.create(ctx, input)
}
