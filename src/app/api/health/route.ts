import { NextResponse } from 'next/server'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const [mig] = await prisma.$queryRaw<{ migration_name: string }[]>`
      SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1
    `
    const hb = await prisma.workerHeartbeat.findUnique({ where: { name: 'worker.heartbeat' } })
    const age = hb ? Math.round((Date.now() - hb.lastRunAt.getTime()) / 1000) : null
    const degraded = age === null || age > 300 || !hb?.lastOk
    return NextResponse.json(
      {
        status: degraded ? 'degraded' : 'ok',
        version: env.APP_VERSION,
        db: 'ok',
        migration: mig?.migration_name ?? null,
        workerHeartbeatAgeSec: age,
      },
      { status: degraded ? 503 : 200 },
    )
  } catch {
    return NextResponse.json({ status: 'down', version: env.APP_VERSION, db: 'error' }, { status: 503 })
  }
}
