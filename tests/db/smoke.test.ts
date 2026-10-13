import { expect, test } from 'vitest'
import { withPgClient } from '../helpers/db'
test('conecta a PostgreSQL de prueba', async () => {
  const v = await withPgClient(
    async (c) => (await c.query<{ one: number }>('SELECT 1 AS one')).rows[0]?.one,
  )
  expect(v).toBe(1)
})
