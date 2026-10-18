import { authorize, inScope, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import { instantToLocal } from '@/lib/time'
import {
  balanceOf,
  collected,
  contracted,
  depositRuleFor,
  indicators,
  minDeposit,
  type Balance,
  type Indicators,
} from './domain/balance'

export type PaymentRow = {
  id: string
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: 'POSTED' | 'REVERSED'
  paidAt: Date
  recordedAt: Date
  reference: string | null
  note: string | null
  registeredByName: string
  reversal: { at: Date; reason: string } | null
}

export type EventMoney = { balance: Balance; minDeposit: Cents | null; indicators: Indicators }

export const paymentsQueries = {
  /** Detalle del evento: saldo derivado (I-04), anticipo, indicadores y pagos, con alcance (CA-1). */
  async forEvent(
    ctx: Ctx,
    eventId: string,
    now: Date = new Date(),
  ): Promise<{ money: EventMoney; payments: PaymentRow[]; timeZone: string }> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: {
        venueId: true,
        status: true,
        holdExpiresAt: true,
        eventDate: true,
        timeZone: true,
        cancellationChargeAmount: true,
        venue: { select: { depositRuleType: true, depositRuleValue: true } },
        lines: { where: { removedAt: null }, select: { amount: true } },
      },
    })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId))
      throw new ForbiddenError('Este salón está fuera de tu alcance')
    const [rows, settings] = await Promise.all([
      prisma.payment.findMany({
        where: { eventId },
        orderBy: [{ paidAt: 'asc' }, { id: 'asc' }],
        include: {
          registeredBy: { select: { name: true } },
          reversal: { select: { at: true, reason: true } },
        },
      }),
      prisma.settings.findUniqueOrThrow({ where: { id: 1 } }),
    ])
    const contractedNow = contracted(event.lines)
    const balance = balanceOf({
      status: event.status,
      cancellationChargeAmount: event.cancellationChargeAmount,
      contracted: contractedNow,
      collected: collected(rows),
    })
    const min = minDeposit(depositRuleFor(event.venue, settings), contractedNow)
    return {
      timeZone: event.timeZone,
      money: {
        balance,
        minDeposit: min,
        indicators: indicators({
          status: event.status,
          holdExpiresAt: event.holdExpiresAt,
          eventDate: event.eventDate,
          balance,
          minDeposit: min,
          settlementDaysBefore: settings.settlementDaysBefore,
          today: instantToLocal(now, event.timeZone).date,
          now,
        }),
      },
      payments: rows.map((r) => ({
        id: r.id,
        amount: r.amount,
        method: r.method,
        status: r.status,
        paidAt: r.paidAt,
        recordedAt: r.recordedAt,
        reference: r.reference,
        note: r.note,
        registeredByName: r.registeredBy.name,
        reversal: r.reversal,
      })),
    }
  },

  /** Interna (worker `holds.expire` y expiración en línea): cobrado neto por evento (§3.4). */
  async collectedByEvents(eventIds: string[]): Promise<Map<string, Cents>> {
    if (eventIds.length === 0) return new Map()
    const [paid, returned] = await Promise.all([
      prisma.payment.groupBy({
        by: ['eventId'],
        where: { eventId: { in: eventIds }, status: 'POSTED' },
        _sum: { amount: true },
      }),
      prisma.refund.groupBy({
        by: ['eventId'],
        where: { eventId: { in: eventIds }, status: 'POSTED' },
        _sum: { amount: true },
      }),
    ])
    const out = new Map(paid.map((r) => [r.eventId, r._sum.amount ?? 0n]))
    for (const r of returned) out.set(r.eventId, (out.get(r.eventId) ?? 0n) - (r._sum.amount ?? 0n))
    return out
  },
}
