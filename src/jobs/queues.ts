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
  systemNotificationsSend: 'notifications.system.send',
  systemNotificationsStatus: 'notifications.system.status',
  systemNotificationsDlq: 'notifications.system.dlq',
} as const
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES]

/** §8.3: `retryLimit 4` ⇒ 5 intentos totales; el handler sabe cuál es el último por `retryCount`. */
export const REMINDERS_SEND_RETRY_LIMIT = 4
/** §8.3: hasta 5 consultas de estado. */
export const REMINDERS_STATUS_RETRY_LIMIT = 4

/** Avisos del sistema al grupo: mismos límites que los recordatorios (5 intentos, 5 consultas). */
export const SYSTEM_SEND_RETRY_LIMIT = 4
export const SYSTEM_STATUS_RETRY_LIMIT = 4
