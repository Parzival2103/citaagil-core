import { PrismaClient, Prisma } from '@/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { env } from './config'
import { logger } from './logger'
import { isRetryableTxError, pgErrorCode } from './pg-error'

export type Tx = Prisma.TransactionClient

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

function create(): PrismaClient {
  // §5.4: ninguna sentencia ni transacción ociosa retiene candados de forma indefinida.
  const adapter = new PrismaPg({
    connectionString: env.DATABASE_URL,
    statement_timeout: 15_000,
    idle_in_transaction_session_timeout: 10_000,
  })
  return new PrismaClient({
    adapter,
    log: env.LOG_LEVEL === 'debug' ? ['query', 'warn', 'error'] : ['warn', 'error'],
  })
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? create()
if (env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

/**
 * §5.4: `READ COMMITTED`. Solo `40P01`/`40001` (y `P2034` de Prisma) se reintentan, hasta
 * `retries` veces, repitiendo `fn` completa en una transacción nueva. El intento fallido se revirtió
 * entero —incluido su `IdempotencyRecord`—, así que el reintento usa la misma clave sin conflicto.
 */
export async function withTx<T>(
  fn: (tx: Tx) => Promise<T>,
  opts: { timeoutMs?: number; retries?: number } = {},
): Promise<T> {
  const retries = opts.retries ?? 2
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: opts.timeoutMs ?? 15_000,
        maxWait: 5_000,
      })
    } catch (e) {
      if (attempt >= retries || !isRetryableTxError(e)) throw e
      logger.warn(
        { attempt: attempt + 1, sqlstate: pgErrorCode(e) },
        'transacción reintentada por bloqueo mutuo o serialización',
      )
    }
  }
}

export { Prisma }
