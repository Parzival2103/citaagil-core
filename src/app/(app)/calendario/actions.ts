'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { adminBlock, removeAdminBlock } from '@/usecases/admin-block'
import { quickCapture, type QuickCaptureResult } from '@/usecases/quick-capture'
import { formError } from '../form-error'
import { readSlotTimes } from '../slot-form'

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
    if (result.kind === 'created') {
      revalidatePath('/calendario')
      revalidatePath(`/clientes/${result.customerId}`)
    }
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function adminBlockAction(
  _prev: Result<{ occupancyId: string }> | null,
  fd: FormData,
): Promise<Result<{ occupancyId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await adminBlock(ctx, {
      venueId: String(fd.get('venueId') ?? ''),
      date: String(fd.get('date') ?? ''),
      reason: String(fd.get('reason') ?? ''),
      ...readSlotTimes(fd),
    })
    revalidatePath('/calendario')
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function removeAdminBlockAction(occupancyId: string): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await removeAdminBlock(ctx, occupancyId)
    revalidatePath('/calendario')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
