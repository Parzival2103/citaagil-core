'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import type { PayCommissionInput, VoidCommissionPaymentInput } from '@/modules/commissions/schemas'
import { payCommission } from '@/usecases/pay-commission'
import { voidCommissionPayment } from '@/usecases/void-commission-payment'
import { formError } from '../form-error'

const PATH = '/comisiones'

export async function payCommissionAction(fd: FormData): Promise<Result<{ paymentId: string }>> {
  try {
    const ctx = await requireCtx()
    const paidOnRaw = String(fd.get('paidOn') ?? '').trim()
    const noteRaw = String(fd.get('note') ?? '').trim()
    const raw: PayCommissionInput = {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      beneficiaryUserId: String(fd.get('beneficiaryUserId') ?? ''),
      amount: String(fd.get('amount') ?? ''),
      method: String(fd.get('method') ?? '') as PayCommissionInput['method'],
      ...(paidOnRaw ? { paidOn: paidOnRaw } : {}),
      ...(noteRaw ? { note: noteRaw } : {}),
    }
    const result = await payCommission(ctx, raw)
    revalidatePath(PATH)
    return ok({ paymentId: result.paymentId })
  } catch (e) {
    return formError(e)
  }
}

export async function voidCommissionPaymentAction(
  fd: FormData,
): Promise<Result<{ voidId: string }>> {
  try {
    const ctx = await requireCtx()
    const raw: VoidCommissionPaymentInput = {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    }
    const paymentId = String(fd.get('paymentId') ?? '')
    const result = await voidCommissionPayment(ctx, paymentId, raw)
    revalidatePath(PATH)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
