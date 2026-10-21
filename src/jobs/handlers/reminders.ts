import { systemCtx } from '@/lib/authz'
import { REMINDER_ACTOR, sendReminder } from '@/usecases/send-reminder'
import { REMINDERS_SEND_RETRY_LIMIT } from '../queues'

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
