import { createHash } from 'node:crypto'
import { IdempotencyMismatchError } from './errors'

/** Cliente de transacción mínimo para idempotencia (tabla `idempotency_records`). */
export type IdempotencyTx = {
  $queryRaw: <T = unknown>(
    query: TemplateStringsArray,
    ...values: unknown[]
  ) => Promise<T>
  idempotencyRecord: {
    findUniqueOrThrow: (args: {
      where: { scope_key: { scope: string; key: string } }
    }) => Promise<{ requestHash: string; responseJson: unknown }>
    update: (args: {
      where: { id: string }
      data: { responseJson: object }
    }) => Promise<unknown>
  }
}

export function toJsonSafe(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(toJsonSafe)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, toJsonSafe((value as Record<string, unknown>)[k])]),
    )
  }
  return value
}

export function hashRequest(request: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(toJsonSafe(request)))
    .digest('hex')
}

export async function withIdempotency<T>(
  tx: IdempotencyTx,
  p: { scope: string; key: string; actorId: string | null; request: unknown },
  run: () => Promise<T>,
): Promise<{ replayed: boolean; data: T }> {
  const requestHash = hashRequest(p.request)
  const inserted = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO idempotency_records (id, scope, key, request_hash, actor_id, created_at)
    VALUES (gen_random_uuid()::text, ${p.scope}, ${p.key}, ${requestHash}, ${p.actorId}, now())
    ON CONFLICT (scope, key) DO NOTHING
    RETURNING id`
  if (inserted.length === 0) {
    const existing = await tx.idempotencyRecord.findUniqueOrThrow({
      where: { scope_key: { scope: p.scope, key: p.key } },
    })
    if (existing.requestHash !== requestHash) throw new IdempotencyMismatchError()
    return { replayed: true, data: existing.responseJson as T }
  }
  const data = await run()
  await tx.idempotencyRecord.update({
    where: { id: inserted[0]!.id },
    data: { responseJson: toJsonSafe(data) as object },
  })
  return { replayed: false, data }
}
