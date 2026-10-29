import { actorId, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { withIdempotency } from '@/lib/idempotency'
import { currentPlan } from '@/lib/plan'
import { lockEventInScope } from '@/modules/events/lock'
import {
  registerPaymentSchema,
  toPaymentDraft,
  type RegisterPaymentInput,
} from '@/modules/payments/schemas'
import { parseInput } from '@/modules/scheduling/schemas'
import { postPaymentInTx, type PostedPayment } from './post-payment'

/** §3.6 / §5.4: candado → idempotencia → regla de abono. La repetición se re-autoriza (§5.5). */
export async function registerPayment(
  ctx: Ctx,
  eventId: string,
  raw: RegisterPaymentInput,
): Promise<PostedPayment> {
  authorize(ctx, 'payment.register')
  const input = parseInput(registerPaymentSchema, raw)
  const draft = toPaymentDraft(input, { skipProof: currentPlan().name === 'starter' })
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'payment.register',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, ...draft },
      },
      () => postPaymentInTx(tx, ctx, eventId, draft),
    )
    return data
  })
}
