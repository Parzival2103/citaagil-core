'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { eventsService } from '@/modules/events/service'
import { cancelEvent, type CancelEventResult } from '@/usecases/cancel-event'
import { completeEvent } from '@/usecases/complete-event'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { extendHold, type ExtendHoldResult } from '@/usecases/extend-hold'
import { holdEvent, type HoldEventResult } from '@/usecases/hold-event'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { rescheduleEvent, type RescheduleEventResult } from '@/usecases/reschedule-event'
import { reversePayment } from '@/usecases/reverse-payment'
import { retryRender } from '@/usecases/document-access'
import { issueContract, reissueContract } from '@/usecases/issue-contract'
import { issueStatement } from '@/usecases/issue-statement'
import { updateEventData } from '@/usecases/update-event-data'
import { voidRefund } from '@/usecases/void-refund'
import { adjustCommission } from '@/usecases/adjust-commission'
import type { PostedPayment } from '@/usecases/post-payment'
import { formError } from '../../form-error'
import { readPaymentFields } from '../../payment-form'
import { readSlotTimes } from '../../slot-form'

/** Motivo (si lo hay) y la clave idempotente del formulario (§5.5, Task 7). La clave siempre viaja. */
function lineOpts(fd: FormData): { reason?: string; idempotencyKey: string } {
  const reason = String(fd.get('reason') ?? '').trim()
  return { idempotencyKey: String(fd.get('idempotencyKey') ?? ''), ...(reason ? { reason } : {}) }
}

export async function addLineAction(
  eventId: string,
  fd: FormData,
): Promise<Result<{ lineId: string }>> {
  try {
    const ctx = await requireCtx()
    const kind = String(fd.get('kind') ?? '')
    const raw =
      kind === 'PACKAGE' || kind === 'SERVICE'
        ? {
            kind,
            sourceId: String(fd.get('sourceId') ?? ''),
            quantity: Number(fd.get('quantity') ?? 1),
          }
        : kind === 'BASE'
          ? {
              kind: 'BASE' as const,
              description: String(fd.get('description') ?? ''),
              unitAmount: String(fd.get('unitAmount') ?? ''),
              quantity: Number(fd.get('quantity') ?? 1),
            }
          : {
              kind: 'DISCOUNT' as const,
              description: String(fd.get('description') ?? ''),
              amount: String(fd.get('amount') ?? ''),
            }
    const result = await quoteEventLine(
      ctx,
      eventId,
      raw as Parameters<typeof quoteEventLine>[2],
      lineOpts(fd),
    )
    revalidatePath(`/eventos/${eventId}`)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function removeLineAction(
  eventId: string,
  lineId: string,
  idempotencyKey: string,
  reason?: string,
): Promise<Result<{ lineId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await removeEventLine(ctx, eventId, lineId, {
      idempotencyKey,
      ...(reason ? { reason } : {}),
    })
    revalidatePath(`/eventos/${eventId}`)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function updateNonMonetaryAction(
  eventId: string,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await updateEventData(ctx, eventId, {
      ...(fd.has('interestDate')
        ? { interestDate: String(fd.get('interestDate') ?? '') || undefined }
        : {}),
      ...(fd.has('attendees')
        ? { attendees: fd.get('attendees') ? Number(fd.get('attendees')) : null }
        : {}),
      ...(fd.has('type') ? { type: String(fd.get('type') ?? '') || null } : {}),
      ...(fd.has('notes') ? { notes: String(fd.get('notes') ?? '') || null } : {}),
    })
    revalidatePath(`/eventos/${eventId}`)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function addCommentAction(eventId: string, fd: FormData): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await eventsService.addComment(ctx, eventId, { body: String(fd.get('body') ?? '') })
    revalidatePath(`/eventos/${eventId}`)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function changeSellerAction(eventId: string, fd: FormData): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await eventsService.changeSeller(ctx, eventId, {
      sellerId: String(fd.get('sellerId') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidatePath(`/eventos/${eventId}`)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function cancelEventAction(
  eventId: string,
  fd: FormData,
): Promise<Result<CancelEventResult>> {
  try {
    const ctx = await requireCtx()
    const charge = String(fd.get('cancellationCharge') ?? '').trim()
    const result = await cancelEvent(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
      ...(charge ? { cancellationCharge: charge } : {}),
    })
    revalidatePath(`/eventos/${eventId}`)
    revalidatePath('/calendario')
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

function revalidateEvent(eventId: string): void {
  revalidatePath(`/eventos/${eventId}`)
  revalidatePath('/calendario')
  // V6a: registrar un abono pendiente mueve la cola de Cobros y los pendientes de Inicio.
  revalidatePath('/cobros')
  revalidatePath('/inicio')
}

export async function holdEventAction(
  eventId: string,
  fd: FormData,
): Promise<Result<HoldEventResult>> {
  try {
    const ctx = await requireCtx()
    const reason = String(fd.get('reason') ?? '').trim()
    const result = await holdEvent(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      ...readSlotTimes(fd),
      ...(reason ? { reason } : {}),
      ...(fd.get('withPayment') === '1' ? { payment: readPaymentFields(fd, 'pay') } : {}),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function confirmWithoutDepositAction(
  eventId: string,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await confirmWithoutDeposit(ctx, eventId, { reason: String(fd.get('reason') ?? '') })
    revalidateEvent(eventId)
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}

export async function extendHoldAction(
  eventId: string,
  fd: FormData,
): Promise<Result<ExtendHoldResult>> {
  try {
    const ctx = await requireCtx()
    const key = String(fd.get('idempotencyKey') ?? '')
    const result = await extendHold(ctx, eventId, {
      reason: String(fd.get('reason') ?? ''),
      ...(key ? { idempotencyKey: key } : {}),
      ...(fd.get('withPayment') === '1' ? { payment: readPaymentFields(fd, 'pay') } : {}),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function rescheduleEventAction(
  eventId: string,
  fd: FormData,
): Promise<Result<RescheduleEventResult>> {
  try {
    const ctx = await requireCtx()
    const result = await rescheduleEvent(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      venueId: String(fd.get('venueId') ?? ''),
      eventDate: String(fd.get('eventDate') ?? ''),
      ...readSlotTimes(fd),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function completeEventAction(
  eventId: string,
): Promise<Result<{ completedAt: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await completeEvent(ctx, eventId)
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function registerPaymentAction(
  eventId: string,
  fd: FormData,
): Promise<Result<PostedPayment>> {
  try {
    const ctx = await requireCtx()
    const result = await registerPayment(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      ...readPaymentFields(fd),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function reversePaymentAction(
  eventId: string,
  paymentId: string,
  fd: FormData,
): Promise<Result<{ paymentId: string; eventId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await reversePayment(ctx, paymentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateEvent(result.eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function registerRefundAction(
  eventId: string,
  paymentId: string,
  fd: FormData,
): Promise<Result<{ refundId: string }>> {
  try {
    const ctx = await requireCtx()
    const refundedOn = String(fd.get('refundedOn') ?? '').trim()
    const result = await registerRefund(ctx, paymentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      amount: String(fd.get('amount') ?? ''),
      method: String(fd.get('method') ?? '') as 'CASH' | 'TRANSFER' | 'OTHER',
      reason: String(fd.get('reason') ?? ''),
      ...(refundedOn ? { refundedOn } : {}),
    })
    revalidateEvent(result.eventId)
    return ok({ refundId: result.refundId })
  } catch (e) {
    return formError(e)
  }
}

export async function voidRefundAction(
  eventId: string,
  refundId: string,
  fd: FormData,
): Promise<Result<{ refundId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await voidRefund(ctx, refundId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateEvent(result.eventId)
    return ok({ refundId: result.refundId })
  } catch (e) {
    return formError(e)
  }
}

export async function retryRenderAction(
  eventId: string,
  documentId: string,
): Promise<Result<{ requeued: boolean }>> {
  try {
    const ctx = await requireCtx()
    const result = await retryRender(ctx, documentId)
    revalidateEvent(result.eventId)
    return ok({ requeued: result.requeued })
  } catch (e) {
    return formError(e)
  }
}

export async function issueContractAction(
  eventId: string,
  fd: FormData,
): Promise<Result<{ documentId: string; folio: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await issueContract(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
    })
    revalidateEvent(result.eventId)
    return ok({ documentId: result.documentId, folio: result.folio })
  } catch (e) {
    return formError(e)
  }
}

export async function reissueContractAction(
  eventId: string,
  fd: FormData,
): Promise<Result<{ documentId: string; folio: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await reissueContract(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateEvent(result.eventId)
    return ok({ documentId: result.documentId, folio: result.folio })
  } catch (e) {
    return formError(e)
  }
}

export async function issueStatementAction(
  eventId: string,
  fd: FormData,
): Promise<Result<{ documentId: string; folio: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await issueStatement(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
    })
    revalidateEvent(result.eventId)
    return ok({ documentId: result.documentId, folio: result.folio })
  } catch (e) {
    return formError(e)
  }
}

export async function adjustCommissionAction(
  eventId: string,
  fd: FormData,
): Promise<Result<{ entryId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await adjustCommission(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      beneficiaryUserId: String(fd.get('beneficiaryUserId') ?? ''),
      amount: String(fd.get('amount') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateEvent(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
