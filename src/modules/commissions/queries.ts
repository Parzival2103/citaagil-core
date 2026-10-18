import { authorize, inScope, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import { isOverBase } from './domain/entries'

export const commissionsQueries = {
  /** §5.6 `comisionSobreBase` para P/A: base ya comisionada contra el contratado vigente. */
  async forEvent(ctx: Ctx, eventId: string): Promise<{ consumedBase: Cents; overBase: boolean }> {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { venueId: true, lines: { where: { removedAt: null }, select: { amount: true } } },
    })
    if (!event) throw new NotFoundError('Evento')
    authorize(ctx, 'commission.manage')
    if (!inScope(ctx, event.venueId))
      throw new ForbiddenError('Este salón está fuera de tu alcance')
    const sum = await prisma.commissionEntry.aggregate({
      where: { eventId },
      _sum: { baseAmount: true },
    })
    const consumedBase = sum._sum.baseAmount ?? 0n
    const contracted = event.lines.reduce((s, l) => s + l.amount, 0n)
    return { consumedBase, overBase: isOverBase(contracted, consumedBase) }
  },
}
