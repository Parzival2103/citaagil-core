import { prisma } from '@/lib/db'

export async function verifyRestore(): Promise<{
  ok: boolean
  migration: string
  counts: Record<string, number>
  problems: string[]
}> {
  const problems: string[] = []
  const [mig] = await prisma.$queryRaw<{ migration_name: string }[]>`
    SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1
  `
  const pending = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM _prisma_migrations WHERE finished_at IS NULL
  `
  if (Number(pending[0]?.n ?? 0) > 0) problems.push('Hay migraciones sin terminar')
  const counts = {
    user: await prisma.user.count(),
    venues: await prisma.venue.count(),
    occupancies: await prisma.occupancy.count(),
    company: await prisma.company.count(),
    settings: await prisma.settings.count(),
    audit_log: await prisma.auditLog.count(),
  }
  if (counts.company !== 1 || counts.settings !== 1) {
    problems.push('Faltan filas de empresa/configuración')
  }
  if (counts.user === 0) problems.push('No hay usuarios')
  return {
    ok: problems.length === 0,
    migration: mig?.migration_name ?? 'ninguna',
    counts,
    problems,
  }
}
