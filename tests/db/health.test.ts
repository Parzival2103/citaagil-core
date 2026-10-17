import { beforeEach, describe, expect, it } from 'vitest'
import { GET } from '@/app/api/health/route'
import { prisma } from '@/lib/db'
import { truncateAll } from '../helpers/db'
import { latestMigrationName } from '../helpers/migrations'

describe('/api/health', () => {
  beforeEach(truncateAll)
  it('reporta BD, migración y latido', async () => {
    await prisma.workerHeartbeat.create({
      data: { name: 'worker.heartbeat', lastRunAt: new Date(), lastOk: true },
    })
    const res = await GET()
    const body = await res.json()
    expect(res.status).toBe(200)
    expect(body.db).toBe('ok')
    expect(body.migration).toBe(latestMigrationName())
    expect(body.workerHeartbeatAgeSec).toBeLessThan(5)
    expect(body.holdsExpireAgeSec).toBeNull()
  })
  it('reporta la antigüedad del último holds.expire (§8.3)', async () => {
    await prisma.workerHeartbeat.createMany({
      data: [
        { name: 'worker.heartbeat', lastRunAt: new Date(), lastOk: true },
        { name: 'holds.expire', lastRunAt: new Date(Date.now() - 120_000), lastOk: true },
      ],
    })
    const body = await (await GET()).json()
    expect(body.holdsExpireAgeSec).toBeGreaterThanOrEqual(119)
    expect(body.holdsExpireAgeSec).toBeLessThan(130)
  })
  it('degradado sin latido reciente', async () => {
    await prisma.workerHeartbeat.create({
      data: {
        name: 'worker.heartbeat',
        lastRunAt: new Date(Date.now() - 10 * 60_000),
        lastOk: true,
      },
    })
    const res = await GET()
    expect(res.status).toBe(503)
    expect((await res.json()).status).toBe('degraded')
  })
})
