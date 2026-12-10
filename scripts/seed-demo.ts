/**
 * Idempotent demo user for local rehearsal.
 *
 *   cp .env.demo .env
 *   pnpm db:up && pnpm db:deploy && pnpm seed:demo
 *
 * Credentials (defaults):
 *   email:    demo@citaagil.local
 *   password: DemoPass123!
 */
import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { env } from '../src/lib/env'
import { prisma } from '../src/lib/db'

async function ensureCredentialAccount(userId: string, password: string) {
  const hashed = await hashPassword(password)
  const account = await prisma.account.findFirst({
    where: { userId, providerId: 'credential' },
  })
  if (account) {
    await prisma.account.update({ where: { id: account.id }, data: { password: hashed } })
    return
  }
  const now = new Date()
  await prisma.account.create({
    data: {
      id: randomUUID(),
      accountId: userId,
      providerId: 'credential',
      userId,
      password: hashed,
      createdAt: now,
      updatedAt: now,
    },
  })
}

async function main() {
  if (env.APP_MODE === 'production') {
    throw new Error('Refusing to seed demo credentials when APP_MODE=production')
  }

  const email = env.DEMO_EMAIL.trim().toLowerCase()
  const existing = await prisma.user.findUnique({ where: { email } })
  const userId = existing?.id ?? randomUUID()
  const now = new Date()

  if (existing) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { name: env.DEMO_NAME, role: 'OWNER', archivedAt: null },
    })
  } else {
    await prisma.user.create({
      data: {
        id: userId,
        name: env.DEMO_NAME,
        email,
        emailVerified: true,
        role: 'OWNER',
        createdAt: now,
        updatedAt: now,
      },
    })
  }

  await ensureCredentialAccount(userId, env.DEMO_PASSWORD)

  console.log('Demo user ready')
  console.log(`  email:    ${email}`)
  console.log(`  password: ${env.DEMO_PASSWORD}`)
  console.log(`  name:     ${env.DEMO_NAME}`)
  console.log(`  mode:     ${env.APP_MODE}`)
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    await prisma.$disconnect().catch(() => undefined)
    process.exit(1)
  })
