/**
 * SQLSTATE de un error de PostgreSQL. Con `pg` directo viene en `code`; en una consulta cruda de
 * Prisma con `@prisma/adapter-pg` llega como `P2010` y el SQLSTATE real está en
 * `meta.driverAdapterError.cause.originalCode` (verificado con Prisma 7.10.0). Los errores de
 * Prisma traen `clientVersion`; con ellos nunca se lee `code` (sería `P20xx`, no un SQLSTATE).
 */
export function pgErrorCode(e: unknown): string | undefined {
  if (!e || typeof e !== 'object') return undefined
  const err = e as {
    code?: unknown
    clientVersion?: unknown
    meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } }
  }
  if ('clientVersion' in err) {
    const original = err.meta?.driverAdapterError?.cause?.originalCode
    return typeof original === 'string' ? original : undefined
  }
  return typeof err.code === 'string' ? err.code : undefined
}

const RETRYABLE_SQLSTATE = new Set(['40P01', '40001'])

/**
 * §5.4: solo deadlock (`40P01`) y fallo de serialización (`40001`) se reintentan. Prisma reporta
 * algunos como `P2034` sin SQLSTATE. Los conflictos de negocio (`23P01`, `23505`) nunca.
 */
export function isRetryableTxError(e: unknown): boolean {
  if (RETRYABLE_SQLSTATE.has(pgErrorCode(e) ?? '')) return true
  if (!e || typeof e !== 'object') return false
  const err = e as { clientVersion?: unknown; code?: unknown }
  return 'clientVersion' in err && err.code === 'P2034'
}
