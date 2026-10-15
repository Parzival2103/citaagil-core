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
