'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { quickCapture, type QuickCaptureResult } from '@/usecases/quick-capture'
import { formError } from '../form-error'

export async function createDraftAction(
  _prev: Result<QuickCaptureResult> | null,
  fd: FormData,
): Promise<Result<QuickCaptureResult>> {
  try {
    const ctx = await requireCtx()
    const customerId = String(fd.get('customerId') ?? '') || undefined
    const name = String(fd.get('name') ?? '')
    const phone = String(fd.get('phone') ?? '')
    const venueId = String(fd.get('venueId') ?? '') || undefined
    const interestDate = String(fd.get('interestDate') ?? '')
    const confirmDuplicate = fd.get('confirmDuplicate') === '1'

    const result = await quickCapture(ctx, {
      ...(customerId ? { customerId } : { newCustomer: { name, phone } }),
      ...(venueId ? { venueId } : {}),
      interestDate,
      confirmDuplicate,
    })
    if (result.kind === 'created') revalidatePath('/calendario')
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
