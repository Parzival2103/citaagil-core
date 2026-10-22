'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { reconcileMessage, retryMessage } from '@/usecases/retry-message'
import { formError } from '../form-error'

export async function retryMessageAction(
  messageId: string,
  fd: FormData,
): Promise<Result<{ messageId: string }>> {
  try {
    const ctx = await requireCtx()
    const r = await retryMessage(ctx, messageId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
    })
    revalidatePath('/mensajes')
    revalidatePath('/citas/[id]', 'page')
    return ok(r)
  } catch (e) {
    return formError(e)
  }
}

export async function reconcileMessageAction(
  messageId: string,
  action: 'confirmSent' | 'resendAsNew',
  fd: FormData,
): Promise<Result<{ messageId: string }>> {
  try {
    const ctx = await requireCtx()
    const note = String(fd.get('note') ?? '').trim()
    const r = await reconcileMessage(ctx, messageId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      action,
      ...(note ? { note } : {}),
    })
    revalidatePath('/mensajes')
    revalidatePath('/citas/[id]', 'page')
    return ok(r)
  } catch (e) {
    return formError(e)
  }
}
