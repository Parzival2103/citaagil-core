import { authorize, inScope, scopeFilter, type Ctx } from '@/lib/authz'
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
  refundAvailable,
  reviewAmount,
  type Balance,
  type Indicators,
} from './domain/balance'
import type { PaymentStatusName } from './domain/review'
import { eventVisibility } from '@/modules/events/visibility'

export type RefundRow = {
  id: string
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: 'POSTED' | 'VOIDED'
  refundedAt: Date
  recordedAt: Date
  reason: string
  void: { at: Date; reason: string } | null
}

export type PaymentRow = {
  id: string
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: PaymentStatusName
  paidAt: Date
  recordedAt: Date
  reference: string | null
  note: string | null
  registeredByName: string
  reversal: { at: Date; reason: string } | null
  review: {
    decision: 'ACCEPTED' | 'REJECTED'
    at: Date
    reason: string | null
    byName: string
  } | null
  hasProof: boolean
  proofKind: 'IMAGE' | 'PDF' | null
  refunds: RefundRow[]
  available: Cents
}

export type CustomerPaymentRow = {
  id: string
  eventId: string
  eventDate: string
  venueName: string
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: PaymentStatusName
  paidAt: Date
  timeZone: string
  refunded: Cents
}

export type HomeBalancePending = {
  id: string
  customerName: string
  eventDate: string
}

function eventScope(ctx: Ctx, venueId: string | undefined) {
  const scope = scopeFilter(ctx)
  if (!venueId) return scope
  if (ctx.venueIds === 'ALL') return { venueId }
  return { venueId: { in: ctx.venueIds.filter((id) => id === venueId) } }
}

export type EventMoney = {
  balance: Balance
  minDeposit: Cents | null
  indicators: Indicators
  /** V6a: dinero de abonos `PENDING_REVIEW`; informativo, no resta del pendiente. */
  inReview: Cents
}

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
        sellerId: true,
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
    if (eventVisibility(ctx, event) === 'row') throw new ForbiddenError()
    const [rows, settings] = await Promise.all([
      prisma.payment.findMany({
        where: { eventId },
        orderBy: [{ paidAt: 'asc' }, { id: 'asc' }],
        include: {
          registeredBy: { select: { name: true } },
          reversal: { select: { at: true, reason: true } },
          review: {
            select: { decision: true, at: true, reason: true, by: { select: { name: true } } },
          },
          proof: { select: { id: true, kind: true } },
          refunds: {
            orderBy: [{ refundedAt: 'asc' }, { id: 'asc' }],
            include: { void: { select: { at: true, reason: true } } },
          },
        },
      }),
      prisma.settings.findUniqueOrThrow({ where: { id: 1 } }),
    ])
    const contractedNow = contracted(event.lines)
    const inReviewNow = reviewAmount(rows)
    const balance = balanceOf({
      status: event.status,
      cancellationChargeAmount: event.cancellationChargeAmount,
      contracted: contractedNow,
      collected: collected(
        rows,
        rows.flatMap((r) => r.refunds),
      ),
    })
    const min = minDeposit(depositRuleFor(event.venue, settings), contractedNow)
    return {
      timeZone: event.timeZone,
      money: {
        balance,
        minDeposit: min,
        inReview: inReviewNow,
        indicators: indicators({
          status: event.status,
          holdExpiresAt: event.holdExpiresAt,
          eventDate: event.eventDate,
          balance,
          minDeposit: min,
          settlementDaysBefore: settings.settlementDaysBefore,
          today: instantToLocal(now, event.timeZone).date,
          now,
          inReview: inReviewNow,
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
        review: r.review
          ? {
              decision: r.review.decision,
              at: r.review.at,
              reason: r.review.reason,
              byName: r.review.by.name,
            }
          : null,
        hasProof: r.proof !== null,
        proofKind: r.proof?.kind ?? null,
        refunds: r.refunds.map((f) => ({
          id: f.id,
          amount: f.amount,
          method: f.method,
          status: f.status,
          refundedAt: f.refundedAt,
          recordedAt: f.recordedAt,
          reason: f.reason,
          void: f.void,
        })),
        available: refundAvailable(r, r.refunds),
      })),
    }
  },

  /** Ficha del cliente (§7.2): pagos de sus eventos en el alcance del usuario; nada fuera (D-20). */
  async listForCustomer(ctx: Ctx, customerId: string): Promise<CustomerPaymentRow[]> {
    authorize(ctx, 'venue.read')
    const ownSeller =
      ctx.actor.kind === 'user' && ctx.actor.role === 'SELLER' ? { sellerId: ctx.actor.id } : {}
    const rows = await prisma.payment.findMany({
      where: { event: { customerId, ...scopeFilter(ctx), ...ownSeller } },
      orderBy: [{ paidAt: 'desc' }, { id: 'desc' }],
      include: {
        event: {
          select: {
            id: true,
            venueId: true,
            sellerId: true,
            eventDate: true,
            timeZone: true,
            venue: { select: { name: true } },
          },
        },
        refunds: { where: { status: 'POSTED' }, select: { amount: true } },
      },
    })
    return rows.flatMap((r) => {
      if (eventVisibility(ctx, r.event) !== 'full') return []
      return [
        {
          id: r.id,
          eventId: r.event.id,
          eventDate: r.event.eventDate,
          venueName: r.event.venue.name,
          amount: r.amount,
          method: r.method,
          status: r.status,
          paidAt: r.paidAt,
          timeZone: r.event.timeZone,
          refunded: r.refunds.reduce((s, f) => s + f.amount, 0n),
        },
      ]
    })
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

  /** Interna (worker `holds.expire` y expiración en línea): dinero en revisión por evento (V6a). */
  async inReviewByEvents(eventIds: string[]): Promise<Map<string, Cents>> {
    if (eventIds.length === 0) return new Map()
    const rows = await prisma.payment.groupBy({
      by: ['eventId'],
      where: { eventId: { in: eventIds }, status: 'PENDING_REVIEW' },
      _sum: { amount: true },
    })
    return new Map(rows.map((r) => [r.eventId, r._sum.amount ?? 0n]))
  },

  /** Inicio: apartado vencido con abono y confirmado con anticipo corto, en alcance. */
  async homeBalancePendings(
    ctx: Ctx,
    venueId?: string,
  ): Promise<{ apartadosConAbono: HomeBalancePending[]; anticiposCortos: HomeBalancePending[] }> {
    authorize(ctx, 'payment.review', venueId)
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    const now = new Date()
    const events = await prisma.event.findMany({
      where: { status: { in: ['HOLD', 'CONFIRMED'] }, ...eventScope(ctx, venueId) },
      orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        status: true,
        holdExpiresAt: true,
        eventDate: true,
        timeZone: true,
        cancellationChargeAmount: true,
        customer: { select: { name: true } },
        venue: { select: { depositRuleType: true, depositRuleValue: true } },
        lines: { where: { removedAt: null }, select: { amount: true } },
        payments: {
          select: {
            amount: true,
            status: true,
            refunds: { select: { amount: true, status: true } },
          },
        },
      },
    })
    const apartadosConAbono: HomeBalancePending[] = []
    const anticiposCortos: HomeBalancePending[] = []
    for (const event of events) {
      const contractedNow = contracted(event.lines)
      const inReview = reviewAmount(event.payments)
      const balance = balanceOf({
        status: event.status,
        cancellationChargeAmount: event.cancellationChargeAmount,
        contracted: contractedNow,
        collected: collected(
          event.payments,
          event.payments.flatMap((payment) => payment.refunds),
        ),
      })
      const flags = indicators({
        status: event.status,
        holdExpiresAt: event.holdExpiresAt,
        eventDate: event.eventDate,
        balance,
        minDeposit: minDeposit(depositRuleFor(event.venue, settings), contractedNow),
        settlementDaysBefore: settings.settlementDaysBefore,
        today: instantToLocal(now, event.timeZone).date,
        now,
        inReview,
      })
      const row = { id: event.id, customerName: event.customer.name, eventDate: event.eventDate }
      if (flags.apartadoVencidoConAbono) apartadosConAbono.push(row)
      if (flags.anticipoInsuficiente) anticiposCortos.push(row)
    }
    return { apartadosConAbono, anticiposCortos }
  },
  countAll(ctx: Ctx): Promise<number> {
    authorize(ctx, 'settings.manage')
    return prisma.payment.count()
  },
}
