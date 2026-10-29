import { authorize, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'

export const venuesQueries = {
  listForCtx(ctx: Ctx) {
    authorize(ctx, 'venue.read')
    const scope = scopeFilter(ctx)
    return prisma.venue.findMany({
      where: { archivedAt: null, ...(scope.venueId ? { id: scope.venueId } : {}) },
      orderBy: { name: 'asc' },
    })
  },
  async getInScope(ctx: Ctx, id: string) {
    authorize(ctx, 'venue.read')
    const v = await prisma.venue.findUnique({ where: { id } })
    if (!v || v.archivedAt) throw new NotFoundError('Salón')
    if (!inScope(ctx, v.id)) throw new ForbiddenError('Este salón está fuera de tu alcance')
    return v
  },
  async countForOnboarding(ctx: Ctx): Promise<{ active: number; ever: boolean }> {
    authorize(ctx, 'venue.manage')
    const [active, all] = await Promise.all([
      prisma.venue.count({ where: { archivedAt: null } }),
      prisma.venue.count(),
    ])
    return { active, ever: all > 0 }
  },
  async firstActive(ctx: Ctx) {
    authorize(ctx, 'venue.read')
    return prisma.venue.findFirst({ where: { archivedAt: null }, orderBy: { createdAt: 'asc' } })
  },
}
