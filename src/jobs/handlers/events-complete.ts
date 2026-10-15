import { systemCtx } from '@/lib/authz'
import { logger } from '@/lib/logger'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { completeEvent } from '@/usecases/complete-event'

export const EVENTS_COMPLETE_ACTOR = 'worker:events.complete'

/** §8.3: `CONFIRMED` con `upper(period) <= now` → `completeEvent`, cada uno en su transacción. */
export async function runEventsComplete(
  now = new Date(),
): Promise<{ checked: number; completed: number }> {
  const ctx = systemCtx(EVENTS_COMPLETE_ACTOR)
  const ids = await schedulingQueries.listCompletableEventIds(now)
  let completed = 0
  for (const id of ids) {
    try {
      await completeEvent(ctx, id)
      completed += 1
    } catch (err) {
      logger.error({ err, eventId: id }, 'events.complete: no se pudo completar el evento')
    }
  }
  return { checked: ids.length, completed }
}
