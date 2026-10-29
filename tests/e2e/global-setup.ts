import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { truncateAll, withPgClient } from '../helpers/db'
import { todayInE2eZone } from './dates'

export const E2E_EMAIL = 'e2e@citaagil.local'
export const E2E_PASSWORD = 'ContraseñaE2E123456'

export default async function globalSetup(): Promise<void> {
  // «Hoy» de toda la corrida: Playwright crea los workers después de globalSetup con el
  // `process.env` del proceso principal, así que todos (también los que reinicia tras un
  // fallo) leen este valor en tests/e2e/dates.ts aunque la corrida cruce la medianoche.
  process.env.E2E_TODAY ??= todayInE2eZone()
  const url = process.env.TEST_DATABASE_URL
  if (!url) throw new Error('TEST_DATABASE_URL no definida')
  const env = { ...process.env, DATABASE_URL: url }

  execSync('pnpm prisma migrate deploy', { stdio: 'inherit', env })
  await truncateAll()
  execSync(
    `OPERATOR=e2e node --import tsx src/cli/index.ts create-owner --email ${E2E_EMAIL} --name "E2E" --password "${E2E_PASSWORD}"`,
    { stdio: 'inherit', env },
  )
  await withPgClient(async (c) => {
    await c.query('INSERT INTO venues (id, name, updated_at) VALUES ($1, $2, NOW())', [
      randomUUID(),
      'Salón E2E',
    ])
    await c.query(
      `INSERT INTO worker_heartbeats (name, last_run_at, last_ok)
       VALUES ('worker.heartbeat', NOW(), true)
       ON CONFLICT (name) DO UPDATE SET last_run_at = NOW(), last_ok = EXCLUDED.last_ok`,
    )
  })
}
