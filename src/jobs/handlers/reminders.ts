import { systemCtx } from '@/lib/authz'
import { pollReminder, reconcileReminders } from '@/usecases/poll-reminder'
import { reconcileSystemNotifications } from '@/usecases/poll-system-notification'
import { REMINDER_ACTOR, sendReminder } from '@/usecases/send-reminder'
import { SYSTEM_NOTIFICATIONS_ACTOR } from '@/usecases/send-system-notification'
import { REMINDERS_SEND_RETRY_LIMIT, REMINDERS_STATUS_RETRY_LIMIT } from '../queues'

/**
 * §8.3: `retry` y `exhausted` lanzan; pg-boss reintenta con backoff y, al agotar, copia el trabajo a
 * `reminders.dlq`. `attempts` del mensaje cuenta intentos reales.
 */
export async function runRemindersSend(
  jobs: readonly { data: { messageId: string; manual?: boolean }; retryCount: number }[],
): Promise<void> {
  const ctx = systemCtx(REMINDER_ACTOR)
  for (const job of jobs) {
    const outcome = await sendReminder(ctx, job.data.messageId, {
      finalAttempt: job.retryCount >= REMINDERS_SEND_RETRY_LIMIT,
      manual: job.data.manual === true,
    })
    if (outcome === 'retry' || outcome === 'exhausted') {
      throw new Error(`reminders.send ${job.data.messageId}: ${outcome}`)
    }
  }
}

export async function runRemindersStatus(
  jobs: readonly { data: { messageId: string }; retryCount: number }[],
): Promise<void> {
  const ctx = systemCtx(REMINDER_ACTOR)
  for (const job of jobs) {
    const outcome = await pollReminder(ctx, job.data.messageId, {
      finalAttempt: job.retryCount >= REMINDERS_STATUS_RETRY_LIMIT,
    })
    if (outcome === 'retry') throw new Error(`reminders.status ${job.data.messageId}: retry`)
  }
}

export async function runRemindersReconcile(): Promise<void> {
  await reconcileReminders(systemCtx(REMINDER_ACTOR))
  // Mismo cron diario, sin cola nueva: los avisos del grupo que quedaron en ACCEPTED.
  await reconcileSystemNotifications(systemCtx(SYSTEM_NOTIFICATIONS_ACTOR))
}
