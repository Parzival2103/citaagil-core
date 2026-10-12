import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { enqueueInTx, ensureQueues, getBoss, QUEUES } from '@/jobs/boss'
import { audit } from '@/modules/audit/service'
import { truncateAll } from '../helpers/db'

describe('pg-boss en la transacción de Prisma (CA-21)', () => {
  beforeAll(async () => {
    const boss = await getBoss()
    await ensureQueues(boss)
  })
  afterAll(async () => {
    const boss = await getBoss()
    await boss.stop({ graceful: false })
  })
  beforeEach(async () => {
    await truncateAll()
    const boss = await getBoss()
    await boss.deleteAllJobs(QUEUES.ping)
  })

  it('rollback elimina el cambio de negocio y el trabajo', async () => {
    await expect(
      withTx(async (tx) => {
        await audit.record(tx, {
          actorId: null,
          actorLabel: 'test',
          action: 'ping',
          entity: 'T',
          entityId: '1',
        })
        const jobId = await enqueueInTx(tx, QUEUES.ping, { n: 1 })
        expect(jobId).toBeTruthy()
        throw new Error('rollback')
      }),
    ).rejects.toThrow('rollback')
    expect(await prisma.auditLog.count()).toBe(0)
    const boss = await getBoss()
    expect(await boss.findJobs(QUEUES.ping)).toHaveLength(0)
  })

  it('commit deja ambos y el worker lo procesa', async () => {
    const boss = await getBoss()
    const seen: unknown[] = []
    const workerId = await boss.work<{ n: number }>(
      QUEUES.ping,
      { pollingIntervalSeconds: 0.5 },
      async (jobs) => {
        for (const j of jobs) seen.push(j.data)
      },
    )
    await withTx(async (tx) => {
      await audit.record(tx, {
        actorId: null,
        actorLabel: 'test',
        action: 'ping',
        entity: 'T',
        entityId: '2',
      })
      await enqueueInTx(tx, QUEUES.ping, { n: 2 })
    })
    const deadline = Date.now() + 10_000
    while (seen.length === 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100))
    await boss.offWork(QUEUES.ping, { id: workerId })
    expect(seen).toEqual([{ n: 2 }])
    expect(await prisma.auditLog.count()).toBe(1)
  })
})
