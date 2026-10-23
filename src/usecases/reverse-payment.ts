import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { reversalOf } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { lockEventInScope } from '@/modules/events/lock'
import { reversePaymentSchema, type ReversePaymentInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'

/**
 * D-12 / §5.4: anular corrige un registro; no devuelve dinero ni cambia el estado del evento (D-14).
 * `event_id` de un pago es inmutable (trigger I-03), así que leerlo antes del candado es seguro.
 */
export async function reversePayment(
  ctx: Ctx,
  paymentId: string,
  raw: ReversePaymentInput,
): Promise<{ paymentId: string; eventId: string }> {
  authorize(ctx, 'payment.reverse')
  const input = parseInput(reversePaymentSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const byId = ctx.actor.id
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
        scope: 'payment.reverse',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { paymentId, reason: input.reason },
      },
      async () => {
        const payment = await tx.payment.findUniqueOrThrow({
          where: { id: paymentId },
          select: { amount: true, status: true },
        })
        // V6a: un abono en revisión se rechaza (no se anula) y uno rechazado nunca contó como cobrado.
        if (payment.status === 'PENDING_REVIEW') {
          throw new ConflictError(
            'PAYMENT_PENDING_REVIEW',
            'Este abono está en revisión: recházalo en lugar de anularlo',
          )
        }
        if (payment.status === 'REJECTED') {
          throw new ConflictError(
            'PAYMENT_REJECTED',
            'Este abono fue rechazado y nunca contó como cobrado',
          )
        }
        // §3.4 / CA-17: un pago con devoluciones vigentes no se anula; primero se anulan ellas.
        if ((await paymentsService.refundedFor(tx, paymentId)) > 0n) {
          throw new ConflictError(
            'PAYMENT_HAS_REFUNDS',
            'Este abono tiene devoluciones vigentes; anúlalas antes de anular el abono',
          )
        }
        const { reversalId } = await paymentsService.reverse(tx, {
          paymentId,
          reason: input.reason,
          byId,
        })
        const accrual = await commissionsService.findAccrual(tx, paymentId)
        if (accrual) {
          await commissionsService.insert(tx, {
            ...reversalOf(accrual),
            eventId,
            sourceType: 'REVERSAL',
            sourceId: reversalId,
          })
        }
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'payment.reverse',
          entity: 'Event',
          entityId: eventId,
          before: { paymentId, status: payment.status, amount: payment.amount },
          after: { paymentId, status: 'REVERSED', reversalId },
          reason: input.reason,
        })
        return { paymentId, eventId }
      },
    )
    return data
  })
}
