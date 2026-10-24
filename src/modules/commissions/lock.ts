import type { Tx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'

export async function lockBeneficiary(tx: Tx, userId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`
  if (!rows[0]) throw new NotFoundError('Usuario')
}
