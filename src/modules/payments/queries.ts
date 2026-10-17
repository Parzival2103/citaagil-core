import { prisma } from '@/lib/db'
import type { Cents } from '@/lib/money'

export const paymentsQueries = {
  /** Interna (worker `holds.expire` y expiración en línea, que corren como sistema): cobrado por evento. */
  async collectedByEvents(eventIds: string[]): Promise<Map<string, Cents>> {
    if (eventIds.length === 0) return new Map()
    const rows = await prisma.payment.groupBy({
      by: ['eventId'],
      where: { eventId: { in: eventIds }, status: 'POSTED' },
      _sum: { amount: true },
    })
    return new Map(rows.map((r) => [r.eventId, r._sum.amount ?? 0n]))
  },
}
