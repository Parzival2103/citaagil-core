export const QUEUES = { ping: 'ping', heartbeat: 'worker.heartbeat' } as const
export type QueueName = (typeof QUEUES)[keyof typeof QUEUES]
