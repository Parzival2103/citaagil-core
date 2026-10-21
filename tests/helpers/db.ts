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

export async function truncateAll(): Promise<void> {
  await withPgClient(async (c) => {
    const { rows } = await c.query<{ tablename: string }>(
      // `document_templates` y `message_templates` son datos de referencia sembrados por la migración.
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'
         AND tablename NOT IN ('_prisma_migrations', 'document_templates', 'message_templates')`,
    )
    if (rows.length > 0) {
      const list = rows.map((r) => `"${r.tablename}"`).join(', ')
      await c.query(`TRUNCATE ${list} RESTART IDENTITY CASCADE`)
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
