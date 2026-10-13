import { beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { IdempotencyMismatchError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { truncateAll } from '../helpers/db'

describe('withIdempotency', () => {
  beforeEach(truncateAll)
  const p = { scope: 'test.op', key: 'k1', actorId: null, request: { amount: 100n } }

  it('ejecuta una vez y repite la respuesta', async () => {
    let runs = 0
    const first = await withTx((tx) =>
      withIdempotency(tx, p, async () => {
        runs++
        return { id: 'r1' }
      }),
    )
    const second = await withTx((tx) =>
      withIdempotency(tx, p, async () => {
        runs++
        return { id: 'r2' }
      }),
    )
    expect(runs).toBe(1)
    expect(first).toEqual({ replayed: false, data: { id: 'r1' } })
    expect(second).toEqual({ replayed: true, data: { id: 'r1' } })
  })
  it('misma clave con payload distinto → IDEMPOTENCY_MISMATCH', async () => {
    await withTx((tx) => withIdempotency(tx, p, async () => 1))
    await expect(
      withTx((tx) => withIdempotency(tx, { ...p, request: { amount: 101n } }, async () => 2)),
    ).rejects.toBeInstanceOf(IdempotencyMismatchError)
  })
  it('si la operación falla no queda registro', async () => {
    await expect(
      withTx((tx) =>
        withIdempotency(tx, p, async () => {
          throw new Error('boom')
        }),
      ),
    ).rejects.toThrow('boom')
    expect(await prisma.idempotencyRecord.count()).toBe(0)
  })
  it('audit.record escribe en la misma transacción', async () => {
    await expect(
      withTx(async (tx) => {
        await audit.record(tx, {
          actorId: null,
          actorLabel: 'test',
          action: 'x',
          entity: 'y',
          entityId: '1',
        })
        throw new Error('rollback')
      }),
    ).rejects.toThrow('rollback')
    expect(await prisma.auditLog.count()).toBe(0)
    await withTx((tx) =>
      audit.record(tx, {
        actorId: null,
        actorLabel: 'test',
        action: 'x',
        entity: 'y',
        entityId: '1',
        after: { v: 1n },
      }),
    )
    const row = await prisma.auditLog.findFirstOrThrow()
    expect(row.after).toEqual({ v: '1' })
  })
})
