import { spawnSync } from 'node:child_process'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { testDatabaseUrl, truncateAll } from '../helpers/db'

/** Corre el healthcheck como lo hace Docker. `TZ` distinta de UTC: `last_run_at` es `timestamp` sin zona. */
function healthcheck(databaseUrl = testDatabaseUrl): number | null {
  const r = spawnSync('node', ['src/jobs/healthcheck.mjs'], {
    env: { ...process.env, DATABASE_URL: databaseUrl, TZ: 'America/Tijuana' },
    timeout: 15_000,
  })
  return r.status
}

const beat = (agoMs: number, lastOk = true) =>
  prisma.workerHeartbeat.create({
    data: { name: 'worker.heartbeat', lastRunAt: new Date(Date.now() - agoMs), lastOk },
  })

describe('healthcheck del contenedor worker', () => {
  beforeEach(truncateAll)

  it('sano con un latido reciente', async () => {
    await beat(60_000)
    expect(healthcheck()).toBe(0)
  })

  it('enfermo con latido viejo, fallido o inexistente (mismo umbral que /api/health)', async () => {
    expect(healthcheck()).toBe(1)
    await beat(10 * 60_000)
    expect(healthcheck()).toBe(1)
    await truncateAll()
    await beat(0, false)
    expect(healthcheck()).toBe(1)
  })

  it('enfermo si no llega a la base', () => {
    expect(healthcheck('postgresql://nadie:nada@127.0.0.1:1/x')).toBe(1)
  })
})
