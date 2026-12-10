import { PrismaClient, Prisma } from '@/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { createWithTx } from '@citaagil/platform/db'
import { env } from './config'
import { logger } from './logger'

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
export const withTx = createWithTx<Tx>({
  // Prisma sobrecarga `$transaction`; el runner de plataforma tipa solo la firma de callback.
  prisma: prisma as unknown as import('@citaagil/platform/db').TransactionRunner<Tx>,
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  logger,
})

export { Prisma }
