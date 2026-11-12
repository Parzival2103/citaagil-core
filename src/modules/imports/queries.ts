import type { PrismaClient } from '@/generated/prisma/client'
import type { Tx } from '@/lib/db'

type Db = PrismaClient | Tx

export type ImportEntity = 'customer' | 'event' | 'payment' | 'expense'

/** D-30: lecturas de `import_records`. Única vía; nadie más consulta la tabla. */
export const importsQueries = {
  async previous(
    db: Db,
    sourceSystem: string,
  ): Promise<Map<string, { targetId: string; contentHash: string }>> {
    const rows = await db.importRecord.findMany({
      where: { sourceSystem },
      select: { entity: true, sourceKey: true, targetId: true, contentHash: true },
    })
    return new Map(
      rows.map((r) => [
        `${r.entity}|${r.sourceKey}`,
        { targetId: r.targetId, contentHash: r.contentHash },
      ]),
    )
  },

  /**
   * Huella barata de lo importado con este sistema (§5.3, guardia 4): `import_records` solo crece
   * (trigger sin UPDATE/DELETE), así que si el conteo cambió, otra corrida escribió en medio.
   */
  async countBySystem(db: Db, sourceSystem: string): Promise<number> {
    return db.importRecord.count({ where: { sourceSystem } })
  },

  /** «Antes de operar» (diseño §5.3): eventos, abonos y gastos que no vinieron del importador. */
  async countManual(db: Db): Promise<{ events: number; payments: number; expenses: number }> {
    const [row] = await db.$queryRaw<{ events: bigint; payments: bigint; expenses: bigint }[]>`
      SELECT
        (SELECT count(*) FROM events e WHERE NOT EXISTS
          (SELECT 1 FROM import_records r WHERE r.entity = 'event' AND r.target_id = e.id)) AS events,
        (SELECT count(*) FROM payments p WHERE NOT EXISTS
          (SELECT 1 FROM import_records r WHERE r.entity = 'payment' AND r.target_id = p.id)) AS payments,
        (SELECT count(*) FROM expenses x WHERE NOT EXISTS
          (SELECT 1 FROM import_records r WHERE r.entity = 'expense' AND r.target_id = x.id)) AS expenses`
    return {
      events: Number(row?.events ?? 0n),
      payments: Number(row?.payments ?? 0n),
      expenses: Number(row?.expenses ?? 0n),
    }
  },
}
