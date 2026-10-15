export const QUEUES = {
  ping: 'ping',
  heartbeat: 'worker.heartbeat',
  holdsExpire: 'holds.expire',
  eventsComplete: 'events.complete',
} as const
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES]
