import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { testDatabaseUrl } from '../helpers/db'
import {
  auditOf,
  occupancyOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const worker = systemCtx('worker:holds.expire')
const oneSecondAgo = () => new Date(Date.now() - 1_000)
const inOneHour = () => new Date(Date.now() + 3_600_000)

describe('expireHoldIfDue', () => {
  beforeEach(resetScheduling)

  it('HOLD vencido sin pagos → EXPIRED, borra la ocupación y audita como worker (CA-23)', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    expect(await expireHoldIfDue(worker, event.id)).toEqual({ expired: true })
    const after = await prisma.event.findUniqueOrThrow({ where: { id: event.id } })
    expect(after.status).toBe('EXPIRED')
    expect(after.expiredAt).not.toBeNull()
    expect(after.eventDate).toBe('2030-03-16')
    expect(await occupancyOf(event.id)).toBeNull()
    const audit = await auditOf(event.id)
    expect(audit.map((a) => [a.action, a.actorLabel, a.actorId])).toEqual([
      ['event.expire', 'worker:holds.expire', null],
    ])
  })

  it('vigente, o en otro estado → no hace nada', async () => {
    const venue = await seedVenue()
    const live = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
    const draft = await seedEvent(venue.id, { eventDate: '2030-03-17' })
    expect(await expireHoldIfDue(worker, live.id)).toEqual({ expired: false })
    expect(await expireHoldIfDue(worker, draft.id)).toEqual({ expired: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: live.id } })).status).toBe('HOLD')
    expect(await occupancyOf(live.id)).not.toBeNull()
  })

  it('un usuario no puede invocarla: es acción de sistema (CA-23)', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    await expect(expireHoldIfDue(owner, event.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('dos disparos concurrentes con la misma clave expiran una sola vez (§5.5)', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: oneSecondAgo() })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      // Ambos disparos esperan el candado de la fila. El segundo encuentra el evento EXPIRED
      // y devuelve la respuesta guardada del primero.
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const first = expireHoldIfDue(worker, event.id)
      await waitForLockWait(observer, 1)
      const second = expireHoldIfDue(systemCtx('inline:event.hold', 'user:u-seller'), event.id)
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      const [a, b] = [await first, await second]
      expect(a).toEqual({ expired: true })
      expect(b).toEqual(a)
    } finally {
      await holder.end()
      await observer.end()
    }
    expect((await auditOf(event.id)).filter((r) => r.action === 'event.expire')).toHaveLength(1)
    expect(
      await prisma.idempotencyRecord.count({
        where: { scope: 'event.hold', key: { startsWith: `hold-expire:${event.id}:` } },
      }),
    ).toBe(1)
  })

  it('runHoldsExpire recorre vencidos de cualquier salón y registra su latido', async () => {
    const a = await seedVenue({ name: 'A' })
    const b = await seedVenue({ name: 'B' })
    const dueA = await seedHeldEvent(a.id, { holdExpiresAt: oneSecondAgo() })
    const dueB = await seedHeldEvent(b.id, { holdExpiresAt: oneSecondAgo() })
    const live = await seedHeldEvent(a.id, { eventDate: '2030-03-17', holdExpiresAt: inOneHour() })
    expect(await runHoldsExpire()).toEqual({ checked: 2, expired: 2 })
    for (const id of [dueA.id, dueB.id]) {
      expect((await prisma.event.findUniqueOrThrow({ where: { id } })).status).toBe('EXPIRED')
    }
    expect((await prisma.event.findUniqueOrThrow({ where: { id: live.id } })).status).toBe('HOLD')
    const beat = await prisma.workerHeartbeat.findUniqueOrThrow({ where: { name: 'holds.expire' } })
    expect(beat.lastOk).toBe(true)
    expect(await runHoldsExpire()).toEqual({ checked: 0, expired: 0 })
  })

  it('un no-op no deja clave: si el apartado vuelve a vencer en la misma fecha, expira (§5.5)', async () => {
    const venue = await seedVenue()
    const dueAt = new Date(Date.now() - 60_000)
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: dueAt })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      // El disparo pasa la comprobación previa (vencido) y espera el candado; mientras tanto,
      // alguien lo extiende. Bajo el candado ya no procede.
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const pending = expireHoldIfDue(worker, event.id)
      await waitForLockWait(observer, 1)
      await holder.query(
        `UPDATE events SET hold_expires_at = '2099-01-01 00:00:00' WHERE id = $1`,
        [event.id],
      )
      await holder.query('COMMIT')
      expect(await pending).toEqual({ expired: false })
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await prisma.idempotencyRecord.count()).toBe(0)
    // Mismo vencimiento que la primera vez → misma clave. Debe expirar, no repetir "no expiró".
    await prisma.event.update({ where: { id: event.id }, data: { holdExpiresAt: dueAt } })
    expect(await expireHoldIfDue(worker, event.id)).toEqual({ expired: true })
  })
})
