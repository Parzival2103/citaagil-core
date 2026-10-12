import 'dotenv/config'
import pg from 'pg'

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
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
    )
    if (rows.length === 0) return
    const list = rows.map((r) => `"${r.tablename}"`).join(', ')
    await c.query(`TRUNCATE ${list} RESTART IDENTITY CASCADE`)
  })
}
