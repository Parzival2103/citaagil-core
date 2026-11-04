import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'

export const catalogQueries = {
  listPackages(ctx: Ctx) {
    authorize(ctx, 'event.price.catalog')
    return prisma.package.findMany({ where: { archivedAt: null }, orderBy: { name: 'asc' } })
  },
  listServices(ctx: Ctx) {
    authorize(ctx, 'event.price.catalog')
    return prisma.service.findMany({ where: { archivedAt: null }, orderBy: { name: 'asc' } })
  },
  async getPackage(ctx: Ctx, id: string) {
    authorize(ctx, 'event.price.catalog')
    const row = await prisma.package.findUnique({ where: { id } })
    if (!row || row.archivedAt) throw new NotFoundError('Paquete')
    return row
  },
  async getService(ctx: Ctx, id: string) {
    authorize(ctx, 'event.price.catalog')
    const row = await prisma.service.findUnique({ where: { id } })
    if (!row || row.archivedAt) throw new NotFoundError('Servicio')
    return row
  },
  async countActive(ctx: Ctx): Promise<number> {
    authorize(ctx, 'settings.manage')
    const [packages, services] = await Promise.all([
      prisma.package.count({ where: { archivedAt: null } }),
      prisma.service.count({ where: { archivedAt: null } }),
    ])
    return packages + services
  },
}
