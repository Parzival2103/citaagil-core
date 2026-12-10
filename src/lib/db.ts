import { PrismaClient, Prisma } from '@/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { createWithTx } from '@citaagil/platform/db'
import { createLogger } from '@citaagil/platform/logger'
import { env } from '@/lib/env'

export type Tx = Prisma.TransactionClient

const logger = createLogger({
  service: 'citaagil-core',
  version: '0.1.0',
  level: env.LOG_LEVEL,
})

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

function create(): PrismaClient {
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

export const withTx = createWithTx<Tx>({
  prisma: prisma as unknown as import('@citaagil/platform/db').TransactionRunner<Tx>,
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  logger,
})

export { Prisma }
