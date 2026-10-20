import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { accrualFor } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { stateChanged } from '@/modules/events/lock'
import {
  balanceOf,
  contracted,
  depositRuleFor,
  minDeposit,
} from '@/modules/payments/domain/balance'
import { assertCanRegisterPayment, resolveEffectiveDate } from '@/modules/payments/domain/movements'
import type { PaymentDraft } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { autoIssueContractInTx, issueReceiptInTx } from './issue-document'

export type PostedPayment = { paymentId: string; confirmed: boolean }

/**
 * Regla común de abono (§5.4 `registerPayment`). El llamador ya tiene el candado del evento y lee
 * aquí el estado vigente (en "Apartar y abonar" el evento acaba de pasar a HOLD en esta misma `tx`).
 * Pago → saldo → confirmación condicional por anticipo → ACCRUAL → auditoría, todo o nada.
 */
export async function postPaymentInTx(
  tx: Tx,
  ctx: Ctx,
  eventId: string,
  draft: PaymentDraft,
): Promise<PostedPayment> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, 'payment.register')
  const role = ctx.actor.role
  const event = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      status: true,
      holdExpiresAt: true,
      cancellationChargeAmount: true,
      sellerId: true,
      commissionRateBps: true,
      timeZone: true,
      venue: { select: { depositRuleType: true, depositRuleValue: true } },
      lines: { where: { removedAt: null }, select: { amount: true } },
    },
  })
  const now = new Date()
  const contractedNow = contracted(event.lines)
  const collectedBefore = await paymentsService.collectedFor(tx, eventId)
  const before = balanceOf({
    status: event.status,
    cancellationChargeAmount: event.cancellationChargeAmount,
    contracted: contractedNow,
    collected: collectedBefore,
  })
  const holdExpired =
    event.status === 'HOLD' && event.holdExpiresAt !== null && event.holdExpiresAt <= now
  assertCanRegisterPayment({
    role,
    status: event.status,
    holdExpired,
    amount: draft.amount,
    pending: before.pending,
  })
  const paidAt = resolveEffectiveDate({ role, date: draft.paidOn, timeZone: event.timeZone, now })
  const payment = await paymentsService.insert(tx, {
    eventId,
    draft,
    paidAt,
    registeredById: ctx.actor.id,
  })

  let confirmed = false
  if (event.status === 'HOLD') {
    const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
    const min = minDeposit(depositRuleFor(event.venue, settings), contractedNow)
    if (min !== null && collectedBefore + draft.amount >= min) {
      const moved = await tx.event.updateMany({
        where: { id: eventId, status: 'HOLD' },
        data: { status: 'CONFIRMED', holdExpiresAt: null },
      })
      if (moved.count !== 1) throw stateChanged()
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.confirm',
        entity: 'Event',
        entityId: eventId,
        before: { status: 'HOLD', holdExpiresAt: event.holdExpiresAt },
        after: { status: 'CONFIRMED', paymentId: payment.id, minDeposit: min },
      })
      confirmed = true
    }
  }

  // D-19 / I-07: beneficiario = vendedor actual, tasa congelada en el evento; siempre, aunque el
  // módulo de comisiones esté apagado (decisión 1 de V3).
  const accrual = accrualFor({
    paymentAmount: draft.amount,
    contracted: contractedNow,
    consumedBase: await commissionsService.consumedBase(tx, eventId),
    rateBps: event.commissionRateBps,
    beneficiaryUserId: event.sellerId,
  })
  await commissionsService.insert(tx, {
    ...accrual,
    eventId,
    sourceType: 'PAYMENT',
    sourceId: payment.id,
  })
  // §5.4 y decisión 5 de V4: recibo PENDING + trabajo de render, en esta misma transacción.
  await issueReceiptInTx(tx, ctx, { eventId, paymentId: payment.id })
  // §3.2 / O-02: el evento acaba de quedar confirmado por anticipo.
  if (confirmed) await autoIssueContractInTx(tx, ctx, eventId)
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: 'payment.register',
    entity: 'Event',
    entityId: eventId,
    after: {
      paymentId: payment.id,
      amount: draft.amount,
      method: draft.method,
      paidAt,
      reference: draft.reference,
    },
  })
  return { paymentId: payment.id, confirmed }
}
