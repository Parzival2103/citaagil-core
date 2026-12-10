import { PrismaClient, Prisma } from '@/generated/prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { createWithTx } from '@citaagil/platform/db'
import { createLogger } from '@citaagil/platform/logger'

export type Tx = Prisma.TransactionClient

const logger = createLogger({
  service: 'citaagil-core',
  version: '0.1.0',
  level: process.env.LOG_LEVEL ?? 'info',
})

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

function create(): PrismaClient {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is required to use prisma')
  const adapter = new PrismaPg({
    connectionString: url,
    statement_timeout: 15_000,
    idle_in_transaction_session_timeout: 10_000,
  })
  return new PrismaClient({
    adapter,
    log: process.env.LOG_LEVEL === 'debug' ? ['query', 'warn', 'error'] : ['warn', 'error'],
  })
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? create()
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

export const withTx = createWithTx<Tx>({
  prisma: prisma as unknown as import('@citaagil/platform/db').TransactionRunner<Tx>,
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
  logger,
})

export { Prisma }
