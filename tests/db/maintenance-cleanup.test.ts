import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { runMaintenanceCleanup } from '@/jobs/handlers/maintenance-cleanup'
import { truncateAll } from '../helpers/db'

const DAY = 86_400_000

describe('maintenance.cleanup (§8.3)', () => {
  beforeEach(truncateAll)

  it('borra claves idempotentes y latidos de más de 30 días; conserva lo reciente', async () => {
    const now = new Date('2030-06-01T12:00:00Z')
    await prisma.idempotencyRecord.createMany({
      data: [
        { scope: 'event.hold', key: 'vieja', requestHash: 'h', createdAt: new Date(now.getTime() - 31 * DAY) },
        { scope: 'event.hold', key: 'reciente', requestHash: 'h', createdAt: new Date(now.getTime() - 29 * DAY) },
      ],
    })
    await prisma.workerHeartbeat.createMany({
      data: [
        { name: 'cola.retirada', lastRunAt: new Date(now.getTime() - 31 * DAY) },
        { name: 'holds.expire', lastRunAt: new Date(now.getTime() - 60_000) },
      ],
    })
    expect(await runMaintenanceCleanup(now)).toEqual({ idempotency: 1, heartbeats: 1 })
    expect((await prisma.idempotencyRecord.findMany()).map((r) => r.key)).toEqual(['reciente'])
    expect((await prisma.workerHeartbeat.findMany({ orderBy: { name: 'asc' } })).map((h) => h.name)).toEqual([
      'holds.expire',
      'maintenance.cleanup',
    ])
  })
})
