import { NextResponse } from 'next/server'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { isMaintenance } from '@/lib/maintenance'

export async function GET() {
  if (process.env.VITRINA === '1') {
    return NextResponse.json({
      status: 'ok',
      version: env.APP_VERSION,
      maintenance: isMaintenance(),
      db: 'omitida',
      mode: 'vitrina',
    })
  }
  try {
    const [mig] = await prisma.$queryRaw<{ migration_name: string }[]>`
      SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1
    `
    const [hb, holds] = await Promise.all([
      prisma.workerHeartbeat.findUnique({ where: { name: 'worker.heartbeat' } }),
      prisma.workerHeartbeat.findUnique({ where: { name: 'holds.expire' } }),
    ])
    const ageOf = (row: { lastRunAt: Date } | null) =>
      row ? Math.round((Date.now() - row.lastRunAt.getTime()) / 1000) : null
    const age = ageOf(hb)
    const degraded = age === null || age > 300 || !hb?.lastOk
    return NextResponse.json(
      {
        status: degraded ? 'degraded' : 'ok',
        version: env.APP_VERSION,
        maintenance: isMaintenance(),
        db: 'ok',
        migration: mig?.migration_name ?? null,
        workerHeartbeatAgeSec: age,
        holdsExpireAgeSec: ageOf(holds),
      },
      { status: degraded ? 503 : 200 },
    )
  } catch {
    return NextResponse.json(
      { status: 'down', version: env.APP_VERSION, maintenance: isMaintenance(), db: 'error' },
      { status: 503 },
    )
  }
}
