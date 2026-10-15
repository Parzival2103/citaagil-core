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

/** Evento mínimo (con vendedor y cliente propios) para pruebas SQL directas con la FK compuesta. */
export async function createEvent(
  c: pg.Client,
  venueId: string,
  opts: { status?: string; eventDate?: string } = {},
): Promise<string> {
  await c.query(
    `INSERT INTO "user" (id, name, email, role, "createdAt", "updatedAt")
     VALUES ('seed-seller', 'Vendedor', 'seed-seller@x.test', 'SELLER', now(), now())
     ON CONFLICT (id) DO NOTHING`,
  )
  const customer = await c.query<{ id: string }>(
    `INSERT INTO customers (id, name, phone, created_at, updated_at)
     VALUES (gen_random_uuid()::text, 'Cliente', '6640000000', now(), now()) RETURNING id`,
  )
  const r = await c.query<{ id: string }>(
    `INSERT INTO events (id, customer_id, venue_id, seller_id, commission_rate_bps, status, event_date, time_zone, created_at, updated_at)
     VALUES (gen_random_uuid()::text, $1, $2, 'seed-seller', 0, $3, $4, 'America/Tijuana', now(), now())
     RETURNING id`,
    [customer.rows[0]!.id, venueId, opts.status ?? 'DRAFT', opts.eventDate ?? '2030-01-10'],
  )
  return r.rows[0]!.id
}

/**
 * Espera a que al menos `minWaiters` sesiones de esta base estén bloqueadas esperando un candado
 * (fila de `events`, clave única o exclusión). Sustituye al `setTimeout(200)` de V0: la prueba avanza
 * solo cuando la otra transacción ya está realmente esperando.
 */
export async function waitForLockWait(
  observer: pg.Client,
  minWaiters = 1,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const { rows } = await observer.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()`,
    )
    if ((rows[0]?.n ?? 0) >= minWaiters) return
    if (Date.now() > deadline) {
      throw new Error(`timeout esperando ${minWaiters} transacción(es) bloqueada(s)`)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
