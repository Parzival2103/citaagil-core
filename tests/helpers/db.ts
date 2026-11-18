import 'dotenv/config'
import pg from 'pg'
import { MESSAGE_TEMPLATE_DEFAULTS } from '@/modules/notifications/domain/templates'

export const testDatabaseUrl = process.env.TEST_DATABASE_URL ?? ''
if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL no definida')
process.env.DATABASE_URL = testDatabaseUrl

export async function withPgClient<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: testDatabaseUrl })
  await client.connect()
  try {
    return await fn(client)
  } finally {
    await client.end()
  }
}

/**
 * Vacía la base entre pruebas. Con un superusuario (local y CI) borra con `DELETE` y los
 * disparadores apagados (`session_replication_role = replica`): ~30 ms contra ~190 ms del
 * `TRUNCATE` de 37 tablas, que se paga en casi cada prueba. Los disparadores de inmutabilidad
 * (I-03, I-05) tampoco corren con `TRUNCATE`. Ninguna secuencia es de una tabla (los folios son
 * secuencias sueltas), así que `RESTART IDENTITY` no reiniciaba nada que el `DELETE` deje.
 */
export async function truncateAll(): Promise<void> {
  await withPgClient(async (c) => {
    const { rows } = await c.query<{ tablename: string }>(
      // `document_templates` y `message_templates` son datos de referencia sembrados por la migración.
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'
         AND tablename NOT IN ('_prisma_migrations', 'document_templates', 'message_templates')`,
    )
    if (rows.length > 0) {
      const { rows: role } = await c.query<{ rolsuper: boolean }>(
        'SELECT rolsuper FROM pg_roles WHERE rolname = current_user',
      )
      if (role[0]?.rolsuper) {
        await c.query('BEGIN')
        await c.query('SET LOCAL session_replication_role = replica')
        for (const r of rows) await c.query(`DELETE FROM "${r.tablename}"`)
        await c.query('COMMIT')
      } else {
        const list = rows.map((r) => `"${r.tablename}"`).join(', ')
        await c.query(`TRUNCATE ${list} RESTART IDENTITY CASCADE`)
      }
    }
    // Las pruebas editan plantillas de WhatsApp: cada base limpia vuelve a los textos sembrados.
    for (const [key, body] of Object.entries(MESSAGE_TEMPLATE_DEFAULTS)) {
      await c.query(
        `UPDATE message_templates SET body = $2, recipients = 'STAFF', enabled = true, updated_at = now() WHERE key = $1`,
        [key, body],
      )
    }
  })
}
