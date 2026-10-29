import { z } from 'zod'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { withIdempotency } from '@/lib/idempotency'
import { currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { paymentInputSchema, toPaymentDraft } from '@/modules/payments/schemas'
import { idempotencyKeySchema, parseInput, reasonSchema } from '@/modules/scheduling/schemas'
import { postPaymentInTx, type PostedPayment } from './post-payment'

const extendRequestSchema = z
  .object({
    reason: reasonSchema,
    idempotencyKey: idempotencyKeySchema.optional(),
    payment: paymentInputSchema.optional(),
  })
  .refine((v) => !v.payment || v.idempotencyKey, {
    message: 'Clave de operación inválida; recarga la página',
    path: ['idempotencyKey'],
  })
export type ExtendHoldRequest = z.input<typeof extendRequestSchema>
export type ExtendHoldResult = { holdExpiresAt: string | null; payment: PostedPayment | null }

/**
 * §3.2: `HOLD → HOLD` con vencimiento `now + Settings.holdHours`, con motivo; sirve también sobre un
 * apartado vencido. "Extender y abonar" (D-15) registra el pago en la misma transacción y solo
 * entonces lleva idempotencia (scope `event.extend`, I-11).
 */
export async function extendHold(
  ctx: Ctx,
  eventId: string,
  raw: ExtendHoldRequest,
): Promise<ExtendHoldResult> {
  authorize(ctx, 'event.manage')
  const input = parseInput(extendRequestSchema, raw)
  const draft = input.payment
    ? toPaymentDraft(input.payment, { skipProof: currentPlan().name === 'starter' })
    : null
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    const run = async (): Promise<ExtendHoldResult> => {
      assertStatus(locked, ['HOLD'])
      const before = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        select: { holdExpiresAt: true },
      })
      const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
      const holdExpiresAt = new Date(Date.now() + settings.holdHours * 3_600_000)
      const updated = await tx.event.updateMany({
        where: { id: eventId, status: 'HOLD' },
        data: { holdExpiresAt },
      })
      if (updated.count !== 1) throw stateChanged()
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.extendHold',
        entity: 'Event',
        entityId: eventId,
        before: { holdExpiresAt: before.holdExpiresAt },
        after: { holdExpiresAt },
        reason: input.reason,
      })
      const payment = draft ? await postPaymentInTx(tx, ctx, eventId, draft) : null
      return {
        holdExpiresAt: payment?.confirmed ? null : holdExpiresAt.toISOString(),
        payment,
      }
    }
    if (!draft) return run()
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.extend',
        key: input.idempotencyKey!,
        actorId: actorId(ctx),
        request: { eventId, reason: input.reason, payment: draft },
      },
      run,
    )
    return data
  })
}
