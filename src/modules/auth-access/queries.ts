import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'

export const authAccessQueries = {
  listUsers(ctx: Ctx) {
    authorize(ctx, 'user.manage')
    return prisma.user.findMany({
      where: { archivedAt: null },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        defaultCommissionBps: true,
        venueAssignments: { select: { venueId: true, venue: { select: { name: true } } } },
      },
    })
  },
  getUser(ctx: Ctx, id: string) {
    authorize(ctx, 'user.manage')
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        defaultCommissionBps: true,
        venueAssignments: { select: { venueId: true } },
      },
    })
  },
  async getOwn(ctx: Ctx): Promise<{ name: string; email: string; phone: string | null }> {
    if (ctx.actor.kind !== 'user') throw new ForbiddenError()
    const u = await prisma.user.findUnique({
      where: { id: ctx.actor.id },
      select: { name: true, email: true, phone: true, archivedAt: true },
    })
    if (!u || u.archivedAt !== null) throw new NotFoundError('Usuario')
    return { name: u.name, email: u.email, phone: u.phone }
  },
  async countActive(ctx: Ctx): Promise<{ total: number; nonOwners: number }> {
    authorize(ctx, 'user.manage')
    const [total, nonOwners] = await Promise.all([
      prisma.user.count({ where: { archivedAt: null } }),
      prisma.user.count({ where: { archivedAt: null, role: { not: 'OWNER' } } }),
    ])
    return { total, nonOwners }
  },
}
