import { prisma } from '@/lib/db'

/** Deja activa la plantilla de formato v1 de cada tipo; nunca borra filas (I-05). */
export async function restoreV1Templates(): Promise<void> {
  await prisma.documentTemplate.updateMany({
    where: { layoutVersion: { not: 1 } },
    data: { isActive: false, activeKind: null },
  })
  for (const kind of ['CONTRACT', 'RECEIPT', 'STATEMENT'] as const) {
    const v1 = await prisma.documentTemplate.findFirstOrThrow({
      where: { kind, layoutVersion: 1 },
      orderBy: { version: 'desc' },
    })
    await prisma.documentTemplate.update({
      where: { id: v1.id },
      data: { isActive: true, activeKind: kind },
    })
  }
}
