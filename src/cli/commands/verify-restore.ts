import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { prisma } from '@/lib/db'
import { sha256 } from '@/modules/documents/domain/hash'

export async function verifyRestore(
  opts: { expectMigration?: string; filesDir?: string } = {},
): Promise<{
  ok: boolean
  migration: string
  counts: Record<string, number>
  documentsChecked: number
  problems: string[]
}> {
  const filesDir = opts.filesDir ?? process.env.FILES_DIR ?? './files'
  const problems: string[] = []
  const [mig] = await prisma.$queryRaw<{ migration_name: string }[]>`
    SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1
  `
  const pending = await prisma.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM _prisma_migrations WHERE finished_at IS NULL
  `
  if (Number(pending[0]?.n ?? 0) > 0) problems.push('Hay migraciones sin terminar')
  if (opts.expectMigration && mig?.migration_name !== opts.expectMigration) {
    problems.push(
      `La migración es ${mig?.migration_name ?? 'ninguna'}; se esperaba ${opts.expectMigration}`,
    )
  }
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
  const docs = await prisma.issuedDocument.findMany({
    where: { renderStatus: 'READY' },
    select: { folio: true, pdfPath: true, contentHash: true },
  })
  for (const d of docs) {
    if (!d.pdfPath || !d.contentHash) {
      problems.push(`${d.folio}: READY sin archivo o sin contentHash`)
      continue
    }
    const file = path.isAbsolute(d.pdfPath) ? d.pdfPath : path.join(filesDir, d.pdfPath)
    try {
      const bytes = await readFile(file)
      if (sha256(bytes) !== d.contentHash) problems.push(`${d.folio}: el contentHash no coincide`)
    } catch {
      problems.push(`${d.folio}: el archivo no existe`)
    }
  }
  const ownerWithPassword = await prisma.user.findFirst({
    where: {
      role: 'OWNER',
      archivedAt: null,
      accounts: { some: { providerId: 'credential', password: { not: null } } },
    },
    select: { id: true },
  })
  if (!ownerWithPassword) problems.push('No hay un Propietario con contraseña')
  await prisma.event.findFirst({ select: { id: true, payments: { select: { amount: true } } } })
  return {
    ok: problems.length === 0,
    migration: mig?.migration_name ?? 'ninguna',
    counts,
    documentsChecked: docs.length,
    problems,
  }
}
