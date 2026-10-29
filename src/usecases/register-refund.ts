import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { formatMoney, parseMoney } from '@/lib/money'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { refundAdjFor } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { lockEventInScope } from '@/modules/events/lock'
import { assertCanRefund, resolveEffectiveDate } from '@/modules/payments/domain/movements'
import { registerRefundSchema, type RegisterRefundInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'

export type RegisterRefundResult = { refundId: string; paymentId: string; eventId: string }

/**
 * §3.4 / §5.4: devolución de dinero real asignada a un pago (≤ disponible). Libera base comisionada
 * con el beneficiario y la tasa del ACCRUAL origen (§5.6). No cambia el estado del evento (D-14).
 */
export async function registerRefund(
  ctx: Ctx,
  paymentId: string,
  raw: RegisterRefundInput,
): Promise<RegisterRefundResult> {
  authorize(ctx, 'refund.manage')
  assertArea(currentPlan().name, 'cobros')
  const input = parseInput(registerRefundSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const amount = parseMoney(input.amount)
  if (amount <= 0n) throw new ValidationError('El importe debe ser mayor que cero', 'amount')
  const head = await prisma.payment.findUnique({
    where: { id: paymentId },
    select: { eventId: true },
  })
  if (!head) throw new NotFoundError('Pago')
  const eventId = head.eventId
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'refund.register',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: {
          paymentId,
          amount,
          method: input.method,
          refundedOn: input.refundedOn ?? null,
          reason: input.reason,
        },
      },
      async (): Promise<RegisterRefundResult> => {
        const event = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: { status: true, timeZone: true },
        })
        assertCanRefund(event.status)
        const payment = await tx.payment.findUniqueOrThrow({
          where: { id: paymentId },
          select: { amount: true, status: true },
        })
        if (payment.status === 'PENDING_REVIEW') {
          throw new ConflictError(
            'PAYMENT_PENDING_REVIEW',
            'Este abono está en revisión; todavía no hay dinero que devolver',
          )
        }
        if (payment.status === 'REJECTED') {
          throw new ConflictError(
            'PAYMENT_REJECTED',
            'Este abono fue rechazado; no hay dinero que devolver',
          )
        }
        if (payment.status !== 'POSTED') {
          throw new ConflictError('PAYMENT_REVERSED', 'No se puede devolver un abono anulado')
        }
        const available = payment.amount - (await paymentsService.refundedFor(tx, paymentId))
        if (amount > available) {
          throw new AppError(
            'REFUND_EXCEEDS_AVAILABLE',
            `La devolución no puede pasar del disponible del abono (${formatMoney(available)})`,
            409,
            'amount',
          )
        }
        let refundedAt: Date
        try {
          refundedAt = resolveEffectiveDate({
            role: actor.role,
            date: input.refundedOn ?? null,
            timeZone: event.timeZone,
            now: new Date(),
          })
        } catch (e) {
          if (e instanceof AppError && e.code === 'PAID_AT_INVALID') {
            const message =
              e.message === 'Solo un administrador registra abonos con fecha anterior'
                ? 'Solo un administrador registra devoluciones con fecha anterior'
                : e.message
            throw new AppError(e.code, message, e.status, 'refundedOn')
          }
          throw e
        }
        const accrual = await commissionsService.findAccrual(tx, paymentId)
        const priorSources = await paymentsService.refundAdjSources(tx, paymentId)
        const refund = await paymentsService.insertRefund(tx, {
          paymentId,
          eventId,
          amount,
          method: input.method,
          refundedAt,
          reason: input.reason,
          byId: actor.id,
        })
        if (accrual) {
          const adj = refundAdjFor({
            refundAmount: amount,
            accrual,
            priorRefundAdjBase: await commissionsService.refundAdjBase(tx, priorSources),
          })
          if (adj) {
            await commissionsService.insert(tx, {
              ...adj,
              eventId,
              sourceType: 'REFUND',
              sourceId: refund.id,
            })
          }
        }
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'refund.register',
          entity: 'Event',
          entityId: eventId,
          after: { refundId: refund.id, paymentId, amount, method: input.method, refundedAt },
          reason: input.reason,
        })
        return { refundId: refund.id, paymentId, eventId }
      },
    )
    return data
  })
}
