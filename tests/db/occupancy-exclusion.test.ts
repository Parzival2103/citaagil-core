import pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { testDatabaseUrl, truncateAll, withPgClient } from '../helpers/db'
import { createBarrier, createEvent, createVenue, insertBlock } from '../helpers/sync'

describe('exclusión de ocupación (CA-2 básico, CA-14 checks)', () => {
  let a: pg.Client, b: pg.Client
  beforeAll(async () => {
    a = new pg.Client({ connectionString: testDatabaseUrl })
    b = new pg.Client({ connectionString: testDatabaseUrl })
    await a.connect()
    await b.connect()
  })
  afterAll(async () => {
    await a.end()
    await b.end()
  })
  beforeEach(truncateAll)

  it('dos transacciones solapadas: exactamente una commitea, la otra recibe 23P01', async () => {
    const venueId = await withPgClient((c) => createVenue(c))
    const barrier = createBarrier()
    await a.query('BEGIN')
    await b.query('BEGIN')
    await insertBlock(a, venueId, '2026-11-14T08:00Z', '2026-11-15T08:00Z') // A inserta y mantiene la tx abierta
    const bAttempt = (async () => {
      await barrier.arrive()
      try {
        await insertBlock(b, venueId, '2026-11-14T20:00Z', '2026-11-15T02:00Z')
        return 'ok' as const
      } catch (e) {
        return (e as { code?: string }).code ?? 'err'
      }
    })()
    barrier.release()
    await new Promise((r) => setTimeout(r, 200)) // B queda bloqueada esperando a A
    await a.query('COMMIT')
    const result = await bAttempt
    expect(result).toBe('23P01')
    await b.query('ROLLBACK')
    const { rows } = await withPgClient((c) =>
      c.query('SELECT count(*)::int AS n FROM occupancies'),
    )
    expect(rows[0].n).toBe(1)
  })

  it('ADMIN_BLOCK bloquea un EVENT solapado y al revés', async () => {
    const v = await withPgClient((c) => createVenue(c))
    await withPgClient(async (c) => {
      const e1 = await createEvent(c, v)
      const e2 = await createEvent(c, v)
      await insertBlock(c, v, '2026-11-14T08:00Z', '2026-11-14T12:00Z')
      await expect(
        c.query(
          `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at)
         VALUES ('ev-overlap', $1, tstzrange('2026-11-14T10:00Z', '2026-11-14T14:00Z', '[)'), 'EVENT', $2, now())`,
          [v, e1],
        ),
      ).rejects.toMatchObject({ code: '23P01' })

      await c.query(
        `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at)
         VALUES ('ev-free', $1, tstzrange('2026-11-15T08:00Z', '2026-11-15T12:00Z', '[)'), 'EVENT', $2, now())`,
        [v, e2],
      )
      await expect(
        insertBlock(c, v, '2026-11-15T10:00Z', '2026-11-15T14:00Z'),
      ).rejects.toMatchObject({ code: '23P01' })
    })
  })

  it('adyacentes [a,b) y [b,c) no chocan; otro salón no choca', async () => {
    const v1 = await withPgClient((c) => createVenue(c, 'A'))
    const v2 = await withPgClient((c) => createVenue(c, 'B'))
    await withPgClient(async (c) => {
      await insertBlock(c, v1, '2026-11-14T08:00Z', '2026-11-14T12:00Z')
      await insertBlock(c, v1, '2026-11-14T12:00Z', '2026-11-14T16:00Z')
      await insertBlock(c, v2, '2026-11-14T08:00Z', '2026-11-14T16:00Z')
    })
  })

  it('UPDATE en sitio no choca consigo mismo pero sí con otra fila', async () => {
    const v = await withPgClient((c) => createVenue(c))
    await withPgClient(async (c) => {
      await insertBlock(c, v, '2026-11-14T08:00Z', '2026-11-14T12:00Z', 'uno')
      await insertBlock(c, v, '2026-11-14T14:00Z', '2026-11-14T16:00Z', 'dos')
      await c.query(
        `UPDATE occupancies SET period = tstzrange('2026-11-14T10:00Z','2026-11-14T13:00Z','[)') WHERE reason = 'uno'`,
      ) // solapa su propio intervalo original
      await expect(
        c.query(
          `UPDATE occupancies SET period = tstzrange('2026-11-14T13:00Z','2026-11-14T15:00Z','[)') WHERE reason = 'uno'`,
        ),
      ).rejects.toMatchObject({ code: '23P01' })
    })
  })

  it('rechaza intervalos vacíos, infinitos o cerrados por la derecha', async () => {
    const v = await withPgClient((c) => createVenue(c))
    await withPgClient(async (c) => {
      await expect(
        insertBlock(c, v, '2026-11-14T08:00Z', '2026-11-14T08:00Z'),
      ).rejects.toMatchObject({ code: '23514' })
      await expect(
        c.query(
          `INSERT INTO occupancies (id, venue_id, period, kind, created_at) VALUES ('x', $1, tstzrange(NULL, '2026-11-14T08:00Z', '[)'), 'ADMIN_BLOCK', now())`,
          [v],
        ),
      ).rejects.toMatchObject({ code: '23514' })
      await expect(
        c.query(
          `INSERT INTO occupancies (id, venue_id, period, kind, created_at) VALUES ('y', $1, tstzrange('2026-11-14T08:00Z', '2026-11-14T09:00Z', '[]'), 'ADMIN_BLOCK', now())`,
          [v],
        ),
      ).rejects.toMatchObject({ code: '23514' })
    })
  })

  it('kind EVENT exige event_id y ADMIN_BLOCK lo prohíbe', async () => {
    const v = await withPgClient((c) => createVenue(c))
    await withPgClient(async (c) => {
      await expect(
        c.query(
          `INSERT INTO occupancies (id, venue_id, period, kind, created_at) VALUES ('e', $1, tstzrange('2026-11-14T08:00Z','2026-11-14T09:00Z','[)'), 'EVENT', now())`,
          [v],
        ),
      ).rejects.toMatchObject({ code: '23514' })
      await expect(
        c.query(
          `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at) VALUES ('f', $1, tstzrange('2026-11-14T08:00Z','2026-11-14T09:00Z','[)'), 'ADMIN_BLOCK', 'ev1', now())`,
          [v],
        ),
      ).rejects.toMatchObject({ code: '23514' })
    })
  })
})
