import type { Tx } from '@/lib/db'
import type { ImportEntity } from './queries'

/** D-30: único escritor de `import_records`, siempre con la `tx` del caso de uso. */
export const importsService = {
  async record(
    tx: Tx,
    r: {
      sourceSystem: string
      entity: ImportEntity
      sourceKey: string
      targetId: string
      runId: string
      contentHash: string
    },
  ): Promise<void> {
    await tx.importRecord.create({ data: r })
  },
}
