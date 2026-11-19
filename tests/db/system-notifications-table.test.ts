import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'

const base = {
  kind: 'event.created',
  payload: { kind: 'event.created' },
  dedupeKey: 'event:e1',
  providerIdempotencyKey: 'k1',
}

describe('system_notifications', () => {
  beforeEach(async () => {
    await prisma.$executeRawUnsafe('ALTER TABLE system_notifications DISABLE TRIGGER USER')
    await prisma.$executeRawUnsafe('DELETE FROM system_notifications')
    await prisma.$executeRawUnsafe('ALTER TABLE system_notifications ENABLE TRIGGER USER')
  })

  it('acepta los cuatro tipos y empieza PENDING', async () => {
    for (const kind of [
      'event.created',
      'payment.registered',
      'expense.registered',
      'event.changed',
    ]) {
      const row = await prisma.systemNotification.create({
        data: { ...base, kind, dedupeKey: `d:${kind}`, providerIdempotencyKey: `k:${kind}` },
      })
      expect(row.status).toBe('PENDING')
      expect(row.attempts).toBe(0)
    }
  })

  it('rechaza un tipo desconocido', async () => {
    await expect(
      prisma.systemNotification.create({ data: { ...base, kind: 'otro' } }),
    ).rejects.toThrow()
  })

  it('dedupe_key es único', async () => {
    await prisma.systemNotification.create({ data: base })
    await expect(prisma.systemNotification.create({ data: base })).rejects.toThrow()
  })

  it('no se puede borrar (histórico)', async () => {
    const row = await prisma.systemNotification.create({ data: base })
    await expect(
      prisma.$executeRawUnsafe(`DELETE FROM system_notifications WHERE id = '${row.id}'`),
    ).rejects.toThrow(/Histórico/)
  })
})
