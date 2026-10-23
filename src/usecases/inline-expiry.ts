import { actorLabel, systemCtx, type Ctx } from '@/lib/authz'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { OccupancyOverlapError } from '@/modules/scheduling/service'
import { withoutMoneyInPlay } from './expirable-holds'
import { expireHoldIfDue } from './expire-hold'

/**
 * P-03 (b): si `attempt` choca con la exclusión y el ocupante es un `HOLD` vencido sin dinero
 * cobrado ni en revisión (D-14, V6a), lo expira con `expireHoldIfDue` —cada uno en su transacción y
 * bajo su candado— y reintenta una sola vez. `excludeEventId` queda fuera de esa lista: al reprogramar, la ocupación actual del
 * propio apartado puede pisar el hueco destino y no debe expirarse. `holdEvent` no lo pasa porque
 * ese evento todavía no ocupa. La transacción que chocó ya hizo rollback (incluido su registro de
 * idempotencia), así que el reintento vuelve a correr completo con la misma clave. Si no hay nada
 * expirable, el `OccupancyOverlapError` original (salón y fecha) sube tal cual.
 */
export async function withInlineExpiry<T>(
  ctx: Ctx,
  name: string,
  attempt: () => Promise<T>,
  excludeEventId?: string,
): Promise<T> {
  try {
    return await attempt()
  } catch (e) {
    if (!(e instanceof OccupancyOverlapError)) throw e
    const ids = await withoutMoneyInPlay(
      (
        await schedulingQueries.findExpirableHoldsOverlapping(e.venueId, e.period, new Date())
      ).filter((id) => id !== excludeEventId),
    )
    if (ids.length === 0) throw e
    const system = systemCtx(name, actorLabel(ctx))
    for (const id of ids) await expireHoldIfDue(system, id)
    return attempt()
  }
}
