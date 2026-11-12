import { authorize, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'

export type DuplicateMatch = { id: string; name: string; phone: string }

export const customersQueries = {
  findDuplicatesByPhone(ctx: Ctx, phone: string): Promise<DuplicateMatch[]> {
    authorize(ctx, 'customer.write')
    // §7: nunca se compara con un teléfono vacío (clientes importados sin teléfono).
    if (phone.trim() === '') return Promise.resolve([])
    return prisma.customer.findMany({
      where: { phone, archivedAt: null },
      select: { id: true, name: true, phone: true },
      orderBy: { name: 'asc' },
    })
  },
  search(ctx: Ctx, term: string) {
    authorize(ctx, 'customer.write')
    const q = term.trim()
    return prisma.customer.findMany({
      where: {
        archivedAt: null,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' as const } },
                { phone: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      take: 50,
    })
  },
  async getWithEventsInScope(ctx: Ctx, id: string) {
    authorize(ctx, 'customer.write')
    const customer = await prisma.customer.findUnique({ where: { id } })
    if (!customer || customer.archivedAt) throw new NotFoundError('Cliente')
    const scope = scopeFilter(ctx)
    const events = await prisma.event.findMany({
      where: { customerId: id, ...scope },
      orderBy: { eventDate: 'desc' },
      include: { venue: { select: { name: true } } },
    })
    return { customer, events }
  },
  countAll(ctx: Ctx): Promise<number> {
    authorize(ctx, 'settings.manage')
    return prisma.customer.count()
  },
}
