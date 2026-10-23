import { systemCtx } from '@/lib/authz'
import { logger } from '@/lib/logger'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { withoutMoneyInPlay } from '@/usecases/expirable-holds'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { recordHeartbeat } from './heartbeat'

export const HOLDS_EXPIRE_ACTOR = 'worker:holds.expire'

/** §8.3: cada vencido en su propia transacción y bajo su candado (dentro de `expireHoldIfDue`). */
export async function runHoldsExpire(
  now = new Date(),
): Promise<{ checked: number; expired: number }> {
  const ctx = systemCtx(HOLDS_EXPIRE_ACTOR)
  const ids = await withoutMoneyInPlay(await schedulingQueries.listDueHoldIds(now))
  let expired = 0
  for (const id of ids) {
    try {
      if ((await expireHoldIfDue(ctx, id)).expired) expired += 1
    } catch (err) {
      logger.error({ err, eventId: id }, 'holds.expire: no se pudo expirar el apartado')
    }
  }
  await recordHeartbeat('holds.expire', true, `${expired}/${ids.length}`)
  return { checked: ids.length, expired }
}
