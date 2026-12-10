import type { EventStatus } from '@/generated/prisma/enums'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { areaOn, assertArea, currentPlan } from '@/lib/plan'
import type { Cents } from '@/lib/money'
import { audit } from '@/modules/audit/service'
import { accrualFor } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { stateChanged } from '@/modules/events/lock'
import { assertCanReceiveGuarantee } from '@/modules/guarantees/domain'
import { guaranteesService } from '@/modules/guarantees/service'
import {
  balanceOf,
  contracted,
  depositRuleFor,
  minDeposit,
} from '@/modules/payments/domain/balance'
import { assertCanRegisterPayment, resolveEffectiveDate } from '@/modules/payments/domain/movements'
import { initialStatus, reviewStatusOf } from '@/modules/payments/domain/review'
import type { PaymentDraft } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { markCustomerWonInTx } from './customer-stage'
import { autoIssueContractInTx, issueReceiptInTx } from './issue-document'
import { notifyPaymentPostedInTx } from './system-notify'

/** El abono en efectivo conserva la forma de siempre; el pendiente agrega `pendingReview`. */
export type PostedPayment = {
  paymentId: string
  confirmed: boolean
  pendingReview?: true
  guaranteeId?: string
}

/** Lo que leen el registro y la aceptación del evento, con el candado ya tomado. */
export const EVENT_FOR_PAYMENT = {
  status: true,
  holdExpiresAt: true,
  cancellationChargeAmount: true,
  sellerId: true,
  commissionRateBps: true,
  timeZone: true,
  venue: { select: { depositRuleType: true, depositRuleValue: true } },
  lines: { where: { removedAt: null }, select: { amount: true } },
} as const

export type PaymentEvent = {
  status: EventStatus
  holdExpiresAt: Date | null
  sellerId: string
  commissionRateBps: number
  venue: { depositRuleType: 'PERCENT' | 'FIXED' | null; depositRuleValue: bigint | null }
}

/**
 * Lo que cambia cuando un abono pasa a contar como cobrado (§3.6): confirmación condicional por
 * anticipo y asiento ACCRUAL. La usan el efectivo al registrarse y `acceptPayment` al aceptar, para
 * que ambos sigan exactamente la misma regla. El llamador ya tiene el candado y ya cambió el estado
 * del abono; `collectedBefore` es el cobrado sin este abono.
 */
export async function settlePaymentInTx(
  tx: Tx,
  ctx: Ctx,
  p: {
    eventId: string
    paymentId: string
    amount: Cents
    collectedBefore: Cents
    contractedNow: Cents
    event: PaymentEvent
    /** `false` si el apartado ya no se considera vigente para confirmar por anticipo. */
    confirmable: boolean
  },
): Promise<boolean> {
  let confirmed = false
  if (p.confirmable && p.event.status === 'HOLD') {
    const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
    const min = minDeposit(depositRuleFor(p.event.venue, settings), p.contractedNow)
    if (min !== null && p.collectedBefore + p.amount >= min) {
      const moved = await tx.event.updateMany({
        where: { id: p.eventId, status: 'HOLD' },
        data: { status: 'CONFIRMED', holdExpiresAt: null },
      })
      if (moved.count !== 1) throw stateChanged()
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.confirm',
        entity: 'Event',
        entityId: p.eventId,
        before: { status: 'HOLD', holdExpiresAt: p.event.holdExpiresAt },
        after: { status: 'CONFIRMED', paymentId: p.paymentId, minDeposit: min },
      })
      confirmed = true
    }
  }
  // D-19 / I-07: beneficiario = vendedor actual, tasa congelada en el evento. El asiento se escribe
  // en todos los planes. Pagar, ajustar y anular un pago de comisión siguen apagados fuera de Max.
  const accrual = accrualFor({
    paymentAmount: p.amount,
    contracted: p.contractedNow,
    consumedBase: await commissionsService.consumedBase(tx, p.eventId),
    rateBps: p.event.commissionRateBps,
    beneficiaryUserId: p.event.sellerId,
  })
  await commissionsService.insert(tx, {
    ...accrual,
    eventId: p.eventId,
    sourceType: 'PAYMENT',
    sourceId: p.paymentId,
  })
  return confirmed
}

/**
 * Regla común de abono (§5.4 `registerPayment`). El llamador ya tiene el candado del evento y lee
 * aquí el estado vigente (en "Apartar y abonar" el evento acaba de pasar a HOLD en esta misma `tx`).
 * Efectivo: abono POSTED → saldo → confirmación condicional por anticipo → ACCRUAL → recibo →
 * auditoría. Transferencia y «depósito u otro» (D-27): abono PENDING_REVIEW con su comprobante y
 * recibo «Pendiente»; no cobra, no confirma y no genera comisión hasta que se acepte. Starter cobra
 * cualquier método al momento (POSTED), sin recibo y sin confirmar por anticipo. El asiento de
 * comisión se escribe igual.
 * Todo o nada.
 */
export async function postPaymentInTx(
  tx: Tx,
  ctx: Ctx,
  eventId: string,
  draft: PaymentDraft,
): Promise<PostedPayment> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, 'payment.register')
  const actor = ctx.actor
  const event = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: EVENT_FOR_PAYMENT,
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
    role: actor.role,
    status: event.status,
    holdExpired,
    amount: draft.amount,
    pending: before.pending,
  })
  const paidAt = resolveEffectiveDate({
    role: actor.role,
    date: draft.paidOn,
    timeZone: event.timeZone,
    now,
  })
  const plan = currentPlan().name
  const status = plan === 'starter' ? 'POSTED' : initialStatus(draft.method)
  const payment = await paymentsService.insert(tx, {
    eventId,
    draft,
    paidAt,
    registeredById: actor.id,
    status,
  })
  if (draft.proofId) {
    await paymentsService.attachProof(tx, {
      proofId: draft.proofId,
      paymentId: payment.id,
      uploadedById: actor.id,
    })
  }

  // D-38: la garantía entra con el abono (mismo método, fecha y revisión) pero fuera de su saldo.
  // El comprobante se queda en el abono. Va antes del recibo para que salga en él.
  let guaranteeId: string | undefined
  if (draft.guaranteeAmount !== undefined) {
    assertArea(plan, 'cobros')
    assertCanReceiveGuarantee({ status: event.status, holdExpired })
    const guaranteeStatus = status === 'POSTED' ? 'HELD' : 'PENDING_REVIEW'
    guaranteeId = (
      await guaranteesService.insert(tx, {
        eventId,
        amount: draft.guaranteeAmount,
        method: draft.method,
        receivedAt: paidAt,
        reference: draft.reference,
        note: draft.note,
        registeredById: actor.id,
        status: guaranteeStatus,
        paymentId: payment.id,
      })
    ).id
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'guarantee.register',
      entity: 'Event',
      entityId: eventId,
      after: {
        guaranteeId,
        paymentId: payment.id,
        amount: draft.guaranteeAmount,
        method: draft.method,
        receivedAt: paidAt,
        status: guaranteeStatus,
      },
    })
  }

  // D-13: registrar un abono (aunque nazca pendiente de revisión) deja al cliente en Ganado.
  await markCustomerWonInTx(tx, eventId)

  let confirmed = false
  if (status === 'POSTED') {
    confirmed = await settlePaymentInTx(tx, ctx, {
      eventId,
      paymentId: payment.id,
      amount: draft.amount,
      collectedBefore,
      contractedNow,
      event,
      confirmable: plan !== 'starter',
    })
    // §5 / D-3: avisa el abono ya contabilizado; el pendiente de revisión avisa al aceptarse.
    await notifyPaymentPostedInTx(tx, ctx, { eventId, paymentId: payment.id, confirmed })
  }
  // §5.4 y decisión 5 de V4: recibo PENDING (render) + trabajo, en esta misma transacción.
  // Starter no tiene documentos: el abono queda en la cuenta corta, sin recibo ni contrato.
  if (areaOn(plan, 'documents')) {
    await issueReceiptInTx(tx, ctx, {
      eventId,
      paymentId: payment.id,
      reviewStatus: reviewStatusOf(status),
    })
    // §3.2 / O-02: el evento acaba de quedar confirmado por anticipo.
    if (confirmed) await autoIssueContractInTx(tx, ctx, eventId)
  }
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
      status,
    },
  })
  return {
    paymentId: payment.id,
    confirmed,
    ...(status === 'PENDING_REVIEW' ? { pendingReview: true as const } : {}),
    ...(guaranteeId ? { guaranteeId } : {}),
  }
}
