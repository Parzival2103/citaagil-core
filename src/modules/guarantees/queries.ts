import type { Prisma } from '@/generated/prisma/client'
import { authorize, can, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import { areaOn, currentPlan } from '@/lib/plan'
import { instantToLocal } from '@/lib/time'
import { eventVisibility } from '@/modules/events/visibility'
import type { PaymentMethodName } from '@/modules/payments/domain/review'
import { guaranteeAvailability, guaranteeState, type GuaranteeStateName } from './domain'

/** Regla 21: en revisión, o en custodia sin resolver. */
export const IN_PLAY = {
  OR: [
    { status: 'PENDING_REVIEW' },
    { status: 'HELD', settlements: { none: { status: 'POSTED' } } },
  ],
} satisfies Prisma.DamageGuaranteeWhereInput

/** Alcance del usuario más el filtro de salón de la URL, que nunca se confía por sí solo (CA-1). */
export function eventScope(ctx: Ctx, venueId: string | undefined) {
  const scope = scopeFilter(ctx)
  if (!venueId) return scope
  if (ctx.venueIds === 'ALL') return { venueId }
  return { venueId: { in: ctx.venueIds.filter((id) => id === venueId) } }
}

export type GuaranteeRow = {
  id: string
  amount: Cents
  state: GuaranteeStateName
  retained: Cents
  returned: Cents
  method: PaymentMethodName
  receivedAt: Date
  registeredByName: string
  /** La que entró con un abono comparte su comprobante y su recibo. */
  paymentId: string | null
  /** Rechazo o anulación, con su motivo. */
  closed: { at: Date; reason: string } | null
  settlement: { id: string; reason: string | null; settledAt: Date } | null
  proofKind: 'IMAGE' | 'PDF' | null
}

export type GuaranteePendingEvent = { eventId: string; customerName: string; eventDate: string }

const eventHead = { id: true, eventDate: true, customer: { select: { name: true } } } as const
const byEventDate = [{ eventDate: 'asc' }, { id: 'asc' }] as const

const toPending = (e: { id: string; eventDate: string; customer: { name: string } }) => ({
  eventId: e.id,
  customerName: e.customer.name,
  eventDate: e.eventDate,
})

export const guaranteesQueries = {
  /** Mismas reglas de acceso que los pagos del evento (D-34). */
  async forEvent(
    ctx: Ctx,
    eventId: string,
    now: Date = new Date(),
  ): Promise<{
    guarantees: GuaranteeRow[]
    live: boolean
    canReceive: boolean
    canManage: boolean
  }> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { venueId: true, sellerId: true, status: true, holdExpiresAt: true },
    })
    if (!event) throw new NotFoundError('Evento')
    if (!inScope(ctx, event.venueId))
      throw new ForbiddenError('Este salón está fuera de tu alcance')
    if (eventVisibility(ctx, event) === 'row') throw new ForbiddenError()
    const rows = await prisma.damageGuarantee.findMany({
      where: { eventId },
      orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
      include: {
        registeredBy: { select: { name: true } },
        review: { select: { at: true, reason: true } },
        voided: { select: { at: true, reason: true } },
        settlements: {
          where: { status: 'POSTED' },
          select: { id: true, retainedAmount: true, reason: true, settledAt: true },
        },
        proof: { select: { kind: true } },
        payment: { select: { proof: { select: { kind: true } } } },
      },
    })
    const live = rows.some((r) => r.status === 'PENDING_REVIEW' || r.status === 'HELD')
    const holdExpired =
      event.status === 'HOLD' && event.holdExpiresAt !== null && event.holdExpiresAt <= now
    return {
      live,
      canReceive:
        !live &&
        areaOn(currentPlan().name, 'cobros') &&
        can(ctx, 'payment.register') &&
        guaranteeAvailability({ status: event.status, holdExpired }).allowed,
      canManage: can(ctx, 'guarantee.manage'),
      guarantees: rows.map((r) => {
        const settlement = r.settlements[0] ?? null
        const closed = r.status === 'VOIDED' ? r.voided : r.status === 'REJECTED' ? r.review : null
        return {
          id: r.id,
          amount: r.amount,
          ...guaranteeState({
            status: r.status,
            amount: r.amount,
            settlement: settlement ? { retained: settlement.retainedAmount } : null,
          }),
          method: r.method,
          receivedAt: r.receivedAt,
          registeredByName: r.registeredBy.name,
          paymentId: r.paymentId,
          closed: closed ? { at: closed.at, reason: closed.reason ?? '' } : null,
          settlement: settlement
            ? { id: settlement.id, reason: settlement.reason, settledAt: settlement.settledAt }
            : null,
          proofKind: (r.proof ?? r.payment?.proof)?.kind ?? null,
        }
      }),
    }
  },

  /**
   * En custodia y sin resolver cuando el evento ya pasó, se canceló o venció. Sin filtro de plan:
   * es dinero del cliente que hay que devolver aunque la instalación baje de paquete.
   */
  async pendingReturn(
    ctx: Ctx,
    venueId?: string,
    now: Date = new Date(),
  ): Promise<GuaranteePendingEvent[]> {
    authorize(ctx, 'guarantee.manage')
    const events = await prisma.event.findMany({
      where: {
        guarantees: { some: { status: 'HELD', settlements: { none: { status: 'POSTED' } } } },
        ...eventScope(ctx, venueId),
      },
      select: { ...eventHead, status: true, timeZone: true },
      orderBy: [...byEventDate],
    })
    return events
      .filter(
        (e) =>
          e.status === 'CANCELLED' ||
          e.status === 'EXPIRED' ||
          e.eventDate < instantToLocal(now, e.timeZone).date,
      )
      .map(toPending)
  },

  /** Apartados con el plazo cumplido que solo siguen vivos por la garantía (regla 21). */
  async expiredHoldsWithOnlyGuarantee(
    ctx: Ctx,
    venueId?: string,
    now: Date = new Date(),
  ): Promise<GuaranteePendingEvent[]> {
    authorize(ctx, 'guarantee.manage')
    const events = await prisma.event.findMany({
      where: {
        status: 'HOLD',
        holdExpiresAt: { lte: now },
        guarantees: { some: IN_PLAY },
        payments: { none: { status: 'PENDING_REVIEW' } },
        ...eventScope(ctx, venueId),
      },
      select: {
        ...eventHead,
        payments: { where: { status: 'POSTED' }, select: { amount: true } },
        refunds: { where: { status: 'POSTED' }, select: { amount: true } },
      },
      orderBy: [...byEventDate],
    })
    const sum = (rows: { amount: bigint }[]) => rows.reduce((total, r) => total + r.amount, 0n)
    return events.filter((e) => sum(e.payments) - sum(e.refunds) === 0n).map(toPending)
  },

  /** Eventos de la lista que tienen una garantía en juego (el apartado no vence). */
  async eventsInPlay(eventIds: string[]): Promise<Set<string>> {
    const rows = await prisma.damageGuarantee.findMany({
      where: { eventId: { in: eventIds }, ...IN_PLAY },
      select: { eventId: true },
    })
    return new Set(rows.map((r) => r.eventId))
  },
}
