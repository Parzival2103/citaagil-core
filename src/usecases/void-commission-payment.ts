import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { assertModule } from '@/modules/appearance/service'
import { audit } from '@/modules/audit/service'
import { inverseOf, payoutEntry } from '@/modules/commissions/domain/entries'
import { lockBeneficiary } from '@/modules/commissions/lock'
import {
  voidCommissionPaymentSchema,
  type VoidCommissionPaymentInput,
} from '@/modules/commissions/schemas'
import { commissionsService } from '@/modules/commissions/service'
import { parseInput } from '@/modules/scheduling/schemas'

export async function voidCommissionPayment(
  ctx: Ctx,
  paymentId: string,
  raw: VoidCommissionPaymentInput,
): Promise<{ voidId: string }> {
  const input = parseInput(voidCommissionPaymentSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  authorize(ctx, 'commission.pay')

  const head = await prisma.commissionPayment.findUnique({
    where: { id: paymentId },
    select: { beneficiaryUserId: true, amount: true, status: true },
  })
  if (!head) throw new NotFoundError('Pago de comisión')

  return withTx(async (tx) => {
    await lockBeneficiary(tx, head.beneficiaryUserId)
    const settings = await tx.settings.findUniqueOrThrow({
      where: { id: 1 },
      select: { enabledModules: true },
    })
    assertModule(parseEnabledModules(settings.enabledModules), 'commissions')

    const { data } = await withIdempotency(
      tx,
      {
        scope: 'commission.payment.void',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { paymentId, reason: input.reason },
      },
      async () => {
        const payment = await tx.commissionPayment.findUniqueOrThrow({
          where: { id: paymentId },
          select: { beneficiaryUserId: true, amount: true, status: true },
        })
        if (payment.status !== 'POSTED') {
          throw new ConflictError('STATE_CHANGED', 'Este pago de comisión ya fue anulado')
        }

        const updated = await tx.commissionPayment.updateMany({
          where: { id: paymentId, status: 'POSTED' },
          data: { status: 'VOIDED' },
        })
        if (updated.count !== 1) {
          throw new ConflictError('STATE_CHANGED', 'Este pago de comisión ya fue anulado')
        }

        const voidRow = await tx.commissionPaymentVoid.create({
          data: {
            commissionPaymentId: paymentId,
            reason: input.reason,
            byId: actor.id,
          },
          select: { id: true },
        })

        const reversal = inverseOf(
          payoutEntry({ beneficiaryUserId: payment.beneficiaryUserId, amount: payment.amount }),
        )
        await commissionsService.insert(tx, {
          ...reversal,
          kind: 'REVERSAL',
          eventId: null,
          sourceType: 'COMMISSION_PAYMENT_VOID',
          sourceId: voidRow.id,
        })

        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'commission.payment.void',
          entity: 'User',
          entityId: payment.beneficiaryUserId,
          after: { paymentId, voidId: voidRow.id, status: 'VOIDED' },
          reason: input.reason,
        })

        return { voidId: voidRow.id }
      },
    )
    return data
  })
}
