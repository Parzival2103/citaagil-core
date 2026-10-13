import { beforeEach, describe, expect, it } from 'vitest'
import { truncateAll, withPgClient } from '../helpers/db'

describe('esquema base', () => {
  beforeEach(truncateAll)
  it('btree_gist instalado y restricciones presentes', async () => {
    await withPgClient(async (c) => {
      const ext = await c.query(`SELECT 1 FROM pg_extension WHERE extname = 'btree_gist'`)
      expect(ext.rowCount).toBe(1)
      const cons = await c.query<{ conname: string }>(
        `SELECT conname FROM pg_constraint WHERE conrelid = 'occupancies'::regclass`,
      )
      const names = cons.rows.map((r) => r.conname)
      expect(names).toEqual(
        expect.arrayContaining([
          'occupancies_period_valid',
          'occupancies_kind_event',
          'occupancies_no_overlap',
        ]),
      )
    })
  })
  it('company y settings solo admiten id = 1', async () => {
    await withPgClient(async (c) => {
      await expect(
        c.query(`INSERT INTO company (id, name, updated_at) VALUES (2, 'x', now())`),
      ).rejects.toThrow(/company_single_row/)
    })
  })
})
