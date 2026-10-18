// Healthcheck del contenedor `worker` (docker-compose.yml). El worker no sirve HTTP, así que el
// HEALTHCHECK de la imagen (fetch a /api/health) no aplica: aquí se mira su latido en la base.
// JS plano con `pg` (sin tsx ni Prisma) porque Docker lo ejecuta cada 30 s.
// Mismo criterio que `src/app/api/health/route.ts`: latido `worker.heartbeat` de hace ≤ 300 s y `last_ok`.
import pg from 'pg'

const MAX_AGE_SEC = 300

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 4_000,
  query_timeout: 4_000,
})

let healthy = false
try {
  await client.connect()
  // `last_run_at` es `timestamp` sin zona en UTC (convención de Prisma). EXTRACT(EPOCH) sobre un
  // `timestamp` no aplica la zona de la sesión ni la del proceso.
  const { rows } = await client.query(
    `SELECT EXTRACT(EPOCH FROM last_run_at)::float8 AS at, last_ok
       FROM worker_heartbeats WHERE name = 'worker.heartbeat'`,
  )
  const row = rows[0]
  healthy = Boolean(row?.last_ok) && Date.now() / 1000 - row.at <= MAX_AGE_SEC
} catch {
  healthy = false
} finally {
  await client.end().catch(() => {})
}
process.exit(healthy ? 0 : 1)
