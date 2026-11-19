import { systemCtx } from '@/lib/authz'
import { pollSystemNotification } from '@/usecases/poll-system-notification'
import {
  SYSTEM_NOTIFICATIONS_ACTOR,
  sendSystemNotification,
} from '@/usecases/send-system-notification'
import { SYSTEM_SEND_RETRY_LIMIT, SYSTEM_STATUS_RETRY_LIMIT } from '../queues'

/**
 * Igual que `runRemindersSend`: `retry` y `exhausted` lanzan; pg-boss reintenta con backoff y, al
 * agotar, copia el trabajo a `notifications.system.dlq`.
 */
export async function runSystemNotificationsSend(
  jobs: readonly { data: { notificationId: string }; retryCount: number }[],
): Promise<void> {
  const ctx = systemCtx(SYSTEM_NOTIFICATIONS_ACTOR)
  for (const job of jobs) {
    const outcome = await sendSystemNotification(ctx, job.data.notificationId, {
      finalAttempt: job.retryCount >= SYSTEM_SEND_RETRY_LIMIT,
    })
    if (outcome === 'retry' || outcome === 'exhausted') {
      throw new Error(`notifications.system.send ${job.data.notificationId}: ${outcome}`)
    }
  }
}

export async function runSystemNotificationsStatus(
  jobs: readonly { data: { notificationId: string }; retryCount: number }[],
): Promise<void> {
  const ctx = systemCtx(SYSTEM_NOTIFICATIONS_ACTOR)
  for (const job of jobs) {
    const outcome = await pollSystemNotification(ctx, job.data.notificationId, {
      finalAttempt: job.retryCount >= SYSTEM_STATUS_RETRY_LIMIT,
    })
    if (outcome === 'retry') {
      throw new Error(`notifications.system.status ${job.data.notificationId}: retry`)
    }
  }
}
