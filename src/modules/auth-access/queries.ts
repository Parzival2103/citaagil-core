import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'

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
}
