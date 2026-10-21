export const QUEUES = {
  ping: 'ping',
  heartbeat: 'worker.heartbeat',
  holdsExpire: 'holds.expire',
  eventsComplete: 'events.complete',
  maintenanceCleanup: 'maintenance.cleanup',
  documentsRender: 'documents.render',
  remindersSend: 'reminders.send',
  remindersStatus: 'reminders.status',
  remindersReconcile: 'reminders.reconcile',
  remindersDlq: 'reminders.dlq',
} as const
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES]

/** §8.3: `retryLimit 4` ⇒ 5 intentos totales; el handler sabe cuál es el último por `retryCount`. */
export const REMINDERS_SEND_RETRY_LIMIT = 4
/** §8.3: hasta 5 consultas de estado. */
export const REMINDERS_STATUS_RETRY_LIMIT = 4
