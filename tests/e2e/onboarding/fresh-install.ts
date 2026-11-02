import { truncateAll, withPgClient } from '../../helpers/db'
import { seedOwnerOnly } from '../global-setup'

/** Instalación vacía: solo el Propietario, sin salón y sin marcas. Los E2E de onboarding parten de aquí. */
export async function resetToFreshInstall(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL
  if (!url) throw new Error('TEST_DATABASE_URL no definida')
  await truncateAll()
  seedOwnerOnly({ ...process.env, DATABASE_URL: url })
  await withPgClient(async (c) => {
    await c.query(
      `INSERT INTO worker_heartbeats (name, last_run_at, last_ok)
       VALUES ('worker.heartbeat', NOW(), true)
       ON CONFLICT (name) DO UPDATE SET last_run_at = NOW(), last_ok = EXCLUDED.last_ok`,
    )
  })
}
