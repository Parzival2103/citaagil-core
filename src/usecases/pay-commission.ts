import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ConflictError, ForbiddenError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { assertModule } from '@/modules/appearance/service'
import { audit } from '@/modules/audit/service'
import { payoutEntry } from '@/modules/commissions/domain/entries'
import { lockBeneficiary } from '@/modules/commissions/lock'
import { payCommissionSchema, type PayCommissionInput } from '@/modules/commissions/schemas'
import { commissionsService } from '@/modules/commissions/service'
import { resolveEffectiveDate } from '@/modules/payments/domain/movements'
import { parseInput } from '@/modules/scheduling/schemas'

export async function payCommission(
  ctx: Ctx,
  raw: PayCommissionInput,
): Promise<{ paymentId: string; balance: string }> {
  const input = parseInput(payCommissionSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  authorize(ctx, 'commission.pay')

  return withTx(async (tx) => {
    await lockBeneficiary(tx, input.beneficiaryUserId)
    const settings = await tx.settings.findUniqueOrThrow({
      where: { id: 1 },
      select: { enabledModules: true },
    })
    assertModule(parseEnabledModules(settings.enabledModules), 'commissions')

    const company = await tx.company.findUniqueOrThrow({
      where: { id: 1 },
      select: { timeZone: true },
    })

    const { data } = await withIdempotency(
      tx,
      {
        scope: 'commission.pay',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: {
          beneficiaryUserId: input.beneficiaryUserId,
          amount: raw.amount,
          method: input.method,
          paidOn: input.paidOn ?? null,
          note: input.note ?? null,
        },
      },
      async () => {
        const balance = await commissionsService.balance(tx, input.beneficiaryUserId)
        const amount = input.amount
        if (amount <= 0n || amount > balance) {
          throw new ConflictError('INSUFFICIENT_BALANCE', 'El importe pasa del saldo por pagar')
        }

        const paidAt = resolveEffectiveDate({
          role: actor.role,
          date: input.paidOn ?? null,
          timeZone: company.timeZone,
          now: new Date(),
        })

        const payment = await tx.commissionPayment.create({
          data: {
            beneficiaryUserId: input.beneficiaryUserId,
            amount,
            method: input.method,
            paidAt,
            note: input.note ?? null,
            byId: actor.id,
          },
          select: { id: true },
        })

        const draft = payoutEntry({ beneficiaryUserId: input.beneficiaryUserId, amount })
        await commissionsService.insert(tx, {
          ...draft,
          eventId: null,
          sourceType: 'COMMISSION_PAYMENT',
          sourceId: payment.id,
        })

        const after = balance - amount
        const balanceStr = after.toString()
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'commission.pay',
          entity: 'User',
          entityId: input.beneficiaryUserId,
          after: { paymentId: payment.id, amount: amount.toString(), balance: balanceStr },
        })
        return { paymentId: payment.id, balance: balanceStr }
      },
    )
    return data
  })
}
