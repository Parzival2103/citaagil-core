import type pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { truncateAll, withPgClient } from '../helpers/db'
import { createEvent, createVenue, insertBlock } from '../helpers/sync'

async function insertEventOccupancy(
  c: pg.Client,
  id: string,
  venueId: string,
  eventId: string,
  startIso: string,
  endIso: string,
): Promise<void> {
  await c.query(
    `INSERT INTO occupancies (id, venue_id, period, kind, event_id, created_at)
     VALUES ($1, $2, tstzrange($4::timestamptz, $5::timestamptz, '[)'), 'EVENT', $3, now())`,
    [id, venueId, eventId, startIso, endIso],
  )
}

describe('FK compuesta occupancies(event_id, venue_id) → events(id, venue_id) (I-02b, CA-14)', () => {
  beforeEach(truncateAll)

  it('existe, es diferible e inicialmente diferida', async () => {
    const { rows } = await withPgClient((c) =>
      c.query(
        `SELECT condeferrable, condeferred FROM pg_constraint
         WHERE conname = 'occupancies_event_id_venue_id_fkey'`,
      ),
    )
    expect(rows).toEqual([{ condeferrable: true, condeferred: true }])
  })

  it('rechaza una ocupación de evento con un salón distinto al del evento', async () => {
    await withPgClient(async (c) => {
      const a = await createVenue(c, 'A')
      const b = await createVenue(c, 'B')
      const eventId = await createEvent(c, a)
      await expect(
        insertEventOccupancy(c, 'o1', b, eventId, '2030-01-10T08:00Z', '2030-01-10T12:00Z'),
      ).rejects.toMatchObject({ code: '23503' })
    })
  })

  it('rechaza una segunda ocupación del mismo evento (índice único)', async () => {
    await withPgClient(async (c) => {
      const a = await createVenue(c, 'A')
      const eventId = await createEvent(c, a)
      await insertEventOccupancy(c, 'o1', a, eventId, '2030-01-10T08:00Z', '2030-01-10T12:00Z')
      await expect(
        insertEventOccupancy(c, 'o2', a, eventId, '2030-02-10T08:00Z', '2030-02-10T12:00Z'),
      ).rejects.toMatchObject({ code: '23505' })
    })
  })

  it('cambiar de salón: events primero y occupancies después commitea; solo events falla al COMMIT', async () => {
    await withPgClient(async (c) => {
      const a = await createVenue(c, 'A')
      const b = await createVenue(c, 'B')
      const eventId = await createEvent(c, a)
      await insertEventOccupancy(c, 'o1', a, eventId, '2030-01-10T08:00Z', '2030-01-10T12:00Z')

      await c.query('BEGIN')
      await c.query('UPDATE events SET venue_id = $1 WHERE id = $2', [b, eventId])
      await c.query(
        `UPDATE occupancies SET venue_id = $1,
           period = tstzrange('2030-01-11T08:00Z', '2030-01-11T12:00Z', '[)')
         WHERE event_id = $2`,
        [b, eventId],
      )
      await c.query('COMMIT')
      const moved = await c.query(
        'SELECT e.venue_id AS ev, o.venue_id AS ov FROM events e JOIN occupancies o ON o.event_id = e.id',
      )
      expect(moved.rows).toEqual([{ ev: b, ov: b }])

      await c.query('BEGIN')
      await c.query('UPDATE events SET venue_id = $1 WHERE id = $2', [a, eventId])
      await expect(c.query('COMMIT')).rejects.toMatchObject({ code: '23503' })
      const after = await c.query('SELECT venue_id FROM events WHERE id = $1', [eventId])
      expect(after.rows[0].venue_id).toBe(b)
    })
  })

  it('un ADMIN_BLOCK (event_id nulo) no activa la FK', async () => {
    await withPgClient(async (c) => {
      const a = await createVenue(c, 'A')
      await insertBlock(c, a, '2030-01-10T08:00Z', '2030-01-10T12:00Z')
      const { rows } = await c.query('SELECT count(*)::int AS n FROM occupancies')
      expect(rows[0].n).toBe(1)
    })
  })
})
