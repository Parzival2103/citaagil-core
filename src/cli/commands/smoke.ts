import { prisma } from '@/lib/db'

/** Prueba de humo de `upgrade-remote.sh` (§2 del diseño V9): sin cuentas de servicio con login web. */
export async function smoke(): Promise<{ ok: boolean; problems: string[] }> {
  const problems: string[] = []
  const company = await prisma.company.findUnique({ where: { id: 1 } })
  const settings = await prisma.settings.findUnique({ where: { id: 1 } })
  if (!company || !settings) problems.push('Faltan filas de empresa o configuración')
  const owners = await prisma.user.count({ where: { role: 'OWNER' } })
  if (owners === 0) problems.push('No hay Propietario')
  // Lecturas a propósito: comprueban que las tablas de autenticación y de eventos respondan.
  // No se usan: `smoke` solo lee y no crea ni corrige nada.
  await Promise.all([
    prisma.account.count(),
    prisma.event.findFirst({ select: { id: true, payments: { select: { id: true } } } }),
  ])
  return { ok: problems.length === 0, problems }
}
