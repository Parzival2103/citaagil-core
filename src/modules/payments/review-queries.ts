import type { EventStatus } from '@/generated/prisma/enums'
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { formatMoney, type Cents } from '@/lib/money'
import { eventScope } from '@/modules/guarantees/queries'
import { balanceOf, contracted, depositRuleFor, minDeposit } from './domain/balance'
import { paymentAvailability } from './domain/movements'
import { holdExpiredForReview, type PaymentMethodName } from './domain/review'
import { paymentsQueries } from './queries'

export type ReviewItem = {
  /** Una garantía sola es su propio elemento; la que entró con un abono va dentro del abono. */
  kind: 'payment' | 'guarantee'
  /** La garantía que entró con este abono, o el importe de la garantía sola. */
  guaranteeAmount: Cents | null
  id: string
  eventId: string
  venueId: string
  venueName: string
  customerName: string
  eventDate: string
  timeZone: string
  eventStatus: EventStatus
  amount: Cents
  method: PaymentMethodName
  paidAt: Date
  recordedAt: Date
  reference: string | null
  note: string | null
  registeredByName: string
  proofKind: 'IMAGE' | 'PDF' | null
  /** Lo que pasaría al aceptar: el revisor lo lee antes de decidir. */
  effect: {
    collected: Cents
    pendingAfter: Cents
    creditAfter: Cents
    minDeposit: Cents | null
    confirms: boolean
    /** Por qué ya no se puede aceptar (se puede rechazar con motivo); `null` si se puede. */
    blockedMessage: string | null
  }
}

const reviewInclude = {
  registeredBy: { select: { name: true } },
  proof: { select: { kind: true } },
  event: {
    select: {
      venueId: true,
      status: true,
      holdExpiresAt: true,
      eventDate: true,
      timeZone: true,
      cancellationChargeAmount: true,
      customer: { select: { name: true } },
      venue: { select: { name: true, depositRuleType: true, depositRuleValue: true } },
      lines: { where: { removedAt: null }, select: { amount: true } },
    },
  },
} as const

export const reviewQueries = {
  /**
   * Decisión 16: abonos y garantías solas `PENDING_REVIEW` en alcance, del más antiguo al más
   * nuevo.
   */
  async queue(ctx: Ctx, venueId?: string): Promise<ReviewItem[]> {
    authorize(ctx, 'payment.review')
    if (ctx.actor.kind !== 'user') throw new ForbiddenError()
    const role = ctx.actor.role
    const where = { status: 'PENDING_REVIEW' as const, event: eventScope(ctx, venueId) }
    const [payments, guarantees] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: { ...reviewInclude, guarantee: { select: { amount: true, status: true } } },
      }),
      prisma.damageGuarantee.findMany({
        where: { ...where, paymentId: null },
        include: reviewInclude,
      }),
    ])
    const rows = [
      ...payments.map((p) => ({
        ...p,
        kind: 'payment' as const,
        at: p.paidAt,
        guaranteeAmount: p.guarantee?.status === 'PENDING_REVIEW' ? p.guarantee.amount : null,
      })),
      ...guarantees.map((g) => ({
        ...g,
        kind: 'guarantee' as const,
        at: g.receivedAt,
        guaranteeAmount: g.amount,
      })),
    ].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime() || a.id.localeCompare(b.id))
    if (rows.length === 0) return []
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    const collectedByEvent = await paymentsQueries.collectedByEvents([
      ...new Set(rows.map((r) => r.eventId)),
    ])
    const now = new Date()
    return rows.map((r) => {
      const e = r.event
      const contractedNow = contracted(e.lines)
      const collectedNow = collectedByEvent.get(r.eventId) ?? 0n
      const balance = balanceOf({
        status: e.status,
        cancellationChargeAmount: e.cancellationChargeAmount,
        contracted: contractedNow,
        collected: collectedNow,
      })
      const holdExpired =
        e.status === 'HOLD' &&
        holdExpiredForReview({ holdExpiresAt: e.holdExpiresAt, now, recordedAt: r.recordedAt })
      // La garantía sola no es un abono: se revisa en cualquier estado y no mueve el saldo.
      const money = r.kind === 'payment' ? r.amount : 0n
      const availability = paymentAvailability({ role, status: e.status, holdExpired })
      let blockedMessage =
        r.kind === 'guarantee' || availability.allowed ? null : availability.message
      if (availability.allowed && e.status === 'CANCELLED' && money > balance.pending) {
        blockedMessage = `El abono pasa del cargo pendiente (${formatMoney(balance.pending)}). No se puede aceptar; puedes rechazarlo con motivo.`
      }
      const min = minDeposit(depositRuleFor(e.venue, settings), contractedNow)
      const after = collectedNow + money
      return {
        kind: r.kind,
        guaranteeAmount: r.guaranteeAmount,
        id: r.id,
        eventId: r.eventId,
        venueId: e.venueId,
        venueName: e.venue.name,
        customerName: e.customer.name,
        eventDate: e.eventDate,
        timeZone: e.timeZone,
        eventStatus: e.status,
        amount: r.amount,
        method: r.method,
        paidAt: r.at,
        recordedAt: r.recordedAt,
        reference: r.reference,
        note: r.note,
        registeredByName: r.registeredBy.name,
        proofKind: r.proof?.kind ?? null,
        effect: {
          collected: collectedNow,
          pendingAfter: balance.exigible > after ? balance.exigible - after : 0n,
          creditAfter: after > balance.exigible ? after - balance.exigible : 0n,
          minDeposit: min,
          confirms:
            r.kind === 'payment' &&
            blockedMessage === null &&
            e.status === 'HOLD' &&
            !holdExpired &&
            min !== null &&
            after >= min,
          blockedMessage,
        },
      }
    })
  },

  async count(ctx: Ctx, venueId?: string): Promise<number> {
    authorize(ctx, 'payment.review')
    const where = { status: 'PENDING_REVIEW' as const, event: eventScope(ctx, venueId) }
    const [payments, guarantees] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.damageGuarantee.count({ where: { ...where, paymentId: null } }),
    ])
    return payments + guarantees
  },

  /** Pendientes de P/A en Inicio (decisión 5): HOLD vencido con dinero solo en revisión y cobrado 0. */
  async holdsExpiredInReview(
    ctx: Ctx,
    venueId?: string,
  ): Promise<{ eventId: string; customerName: string; eventDate: string }[]> {
    authorize(ctx, 'payment.review')
    const events = await prisma.event.findMany({
      where: {
        status: 'HOLD',
        holdExpiresAt: { lte: new Date() },
        payments: { some: { status: 'PENDING_REVIEW' } },
        ...eventScope(ctx, venueId),
      },
      select: { id: true, eventDate: true, customer: { select: { name: true } } },
      orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
    })
    const collected = await paymentsQueries.collectedByEvents(events.map((e) => e.id))
    return events
      .filter((e) => (collected.get(e.id) ?? 0n) === 0n)
      .map((e) => ({ eventId: e.id, customerName: e.customer.name, eventDate: e.eventDate }))
  },
}
