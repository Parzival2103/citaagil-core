'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import type { RegisterExpenseInput } from '@/modules/expenses/schemas'
import { registerExpense } from '@/usecases/register-expense'
import { voidExpense } from '@/usecases/void-expense'
import { formError } from '../form-error'

export async function registerExpenseAction(
  fd: FormData,
): Promise<Result<{ expenseId: string }>> {
  try {
    const ctx = await requireCtx()
    const eventRaw = String(fd.get('eventId') ?? '').trim()
    const venueRaw = String(fd.get('venueId') ?? '').trim()
    const spentRaw = String(fd.get('spentOn') ?? '').trim()
    const supplierRaw = String(fd.get('supplierName') ?? '').trim()
    const noteRaw = String(fd.get('note') ?? '').trim()
    const raw = {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      amount: String(fd.get('amount') ?? ''),
      category: String(fd.get('category') ?? ''),
      method: String(fd.get('method') ?? ''),
      ...(spentRaw ? { spentOn: spentRaw } : {}),
      concept: String(fd.get('concept') ?? ''),
      ...(supplierRaw ? { supplierName: supplierRaw } : {}),
      ...(noteRaw ? { note: noteRaw } : {}),
      ...(eventRaw ? { eventId: eventRaw } : {}),
      ...(venueRaw ? { venueId: venueRaw } : {}),
    }
    const result = await registerExpense(ctx, raw as RegisterExpenseInput)
    revalidatePath('/cobros')
    revalidatePath('/inicio')
    if (eventRaw) revalidatePath(`/eventos/${eventRaw}`)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function voidExpenseAction(
  expenseId: string,
  fd: FormData,
): Promise<Result<{ expenseId: string; voidId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await voidExpense(ctx, expenseId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidatePath('/cobros')
    revalidatePath('/inicio')
    const eventId = String(fd.get('eventId') ?? '').trim()
    if (eventId) revalidatePath(`/eventos/${eventId}`)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
