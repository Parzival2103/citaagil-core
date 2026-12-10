'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import type { SettleGuaranteeInput } from '@/modules/guarantees/schemas'
import { receiveGuarantee } from '@/usecases/receive-guarantee'
import { settleGuarantee } from '@/usecases/settle-guarantee'
import { voidGuarantee } from '@/usecases/void-guarantee'
import { voidGuaranteeSettlement } from '@/usecases/void-guarantee-settlement'
import { formError } from '../../form-error'
import { readPaymentFields } from '../../payment-form'

function revalidate(eventId: string): void {
  revalidatePath(`/eventos/${eventId}`)
  revalidatePath('/cobros')
  revalidatePath('/inicio')
  revalidatePath('/reportes')
}

const text = (fd: FormData, name: string) => String(fd.get(name) ?? '').trim()
const key = (fd: FormData) => ({ idempotencyKey: text(fd, 'idempotencyKey') })

export async function receiveGuaranteeAction(
  eventId: string,
  fd: FormData,
): Promise<Result<unknown>> {
  try {
    const ctx = await requireCtx()
    const result = await receiveGuarantee(ctx, eventId, { ...key(fd), ...readPaymentFields(fd) })
    revalidate(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function settleGuaranteeAction(
  eventId: string,
  guaranteeId: string,
  fd: FormData,
): Promise<Result<unknown>> {
  try {
    const ctx = await requireCtx()
    const method = text(fd, 'method')
    const reason = text(fd, 'reason')
    const settledOn = text(fd, 'settledOn')
    const result = await settleGuarantee(ctx, guaranteeId, {
      ...key(fd),
      retained: text(fd, 'retained'),
      ...(method ? { method: method as SettleGuaranteeInput['method'] } : {}),
      ...(reason ? { reason } : {}),
      ...(settledOn ? { settledOn } : {}),
    })
    revalidate(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function voidGuaranteeAction(
  eventId: string,
  guaranteeId: string,
  fd: FormData,
): Promise<Result<unknown>> {
  try {
    const ctx = await requireCtx()
    const result = await voidGuarantee(ctx, guaranteeId, { ...key(fd), reason: text(fd, 'reason') })
    revalidate(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function voidSettlementAction(
  eventId: string,
  settlementId: string,
  fd: FormData,
): Promise<Result<unknown>> {
  try {
    const ctx = await requireCtx()
    const result = await voidGuaranteeSettlement(ctx, settlementId, {
      ...key(fd),
      reason: text(fd, 'reason'),
    })
    revalidate(eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
