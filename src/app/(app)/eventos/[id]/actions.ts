'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { eventsService } from '@/modules/events/service'
import { cancelEvent, type CancelEventResult } from '@/usecases/cancel-event'
import { quoteEventLine, removeEventLine } from '@/usecases/quote-event-line'
import { formError } from '../../form-error'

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
    const result = await quoteEventLine(ctx, eventId, raw as Parameters<typeof quoteEventLine>[2])
    revalidatePath(`/eventos/${eventId}`)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function removeLineAction(eventId: string, lineId: string): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await removeEventLine(ctx, eventId, lineId)
    revalidatePath(`/eventos/${eventId}`)
    return ok(null)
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
    await eventsService.updateNonMonetary(ctx, eventId, {
      interestDate: String(fd.get('interestDate') ?? '') || undefined,
      attendees: fd.get('attendees') ? Number(fd.get('attendees')) : null,
      type: String(fd.get('type') ?? '') || null,
      notes: String(fd.get('notes') ?? '') || null,
    })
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
