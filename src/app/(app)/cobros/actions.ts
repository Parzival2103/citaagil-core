'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { acceptPayment, type AcceptPaymentResult } from '@/usecases/accept-payment'
import { rejectPayment, type RejectPaymentResult } from '@/usecases/reject-payment'
import {
  acceptGuarantee,
  rejectGuarantee,
  type ReviewedGuarantee,
} from '@/usecases/review-guarantee'
import { formError } from '../form-error'

function revalidateReview(eventId: string): void {
  revalidatePath('/cobros')
  revalidatePath('/inicio')
  revalidatePath(`/eventos/${eventId}`)
  revalidatePath('/calendario')
}

export async function acceptPaymentAction(
  paymentId: string,
  fd: FormData,
): Promise<Result<AcceptPaymentResult>> {
  try {
    const ctx = await requireCtx()
    const result = await acceptPayment(ctx, paymentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
    })
    revalidateReview(result.eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function acceptGuaranteeAction(
  guaranteeId: string,
  fd: FormData,
): Promise<Result<ReviewedGuarantee>> {
  try {
    const ctx = await requireCtx()
    const result = await acceptGuarantee(ctx, guaranteeId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
    })
    revalidateReview(result.eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function rejectGuaranteeAction(
  guaranteeId: string,
  fd: FormData,
): Promise<Result<ReviewedGuarantee>> {
  try {
    const ctx = await requireCtx()
    const result = await rejectGuarantee(ctx, guaranteeId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateReview(result.eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function rejectPaymentAction(
  paymentId: string,
  fd: FormData,
): Promise<Result<RejectPaymentResult>> {
  try {
    const ctx = await requireCtx()
    const result = await rejectPayment(ctx, paymentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateReview(result.eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
