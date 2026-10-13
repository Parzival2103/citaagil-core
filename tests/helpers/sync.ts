import type pg from 'pg'

export function createBarrier() {
  let release!: () => void
  const gate = new Promise<void>((res) => {
    release = res
  })
  return { arrive: () => gate, release }
}

export async function insertBlock(
  c: pg.Client,
  venueId: string,
  startIso: string,
  endIso: string,
  reason = 'test',
): Promise<void> {
  await c.query(
    `INSERT INTO occupancies (id, venue_id, period, kind, reason, created_at)
     VALUES (gen_random_uuid()::text, $1, tstzrange($2::timestamptz, $3::timestamptz, '[)'), 'ADMIN_BLOCK', $4, now())`,
    [venueId, startIso, endIso, reason],
  )
}

export async function createVenue(c: pg.Client, name = 'Salón A'): Promise<string> {
  const r = await c.query<{ id: string }>(
    `INSERT INTO venues (id, name, shifts, created_at, updated_at) VALUES (gen_random_uuid()::text, $1, '[]'::jsonb, now(), now()) RETURNING id`,
    [name],
  )
  return r.rows[0]!.id
}
