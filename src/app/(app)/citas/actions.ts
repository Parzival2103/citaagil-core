'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { scheduleAppointment } from '@/usecases/schedule-appointment'
import { formError } from '../form-error'

/** Texto recortado o `undefined` si el campo viene vacío. */
export async function optional(fd: FormData, name: string): Promise<string | undefined> {
  const v = String(fd.get(name) ?? '').trim()
  return v ? v : undefined
}

export async function revalidateAppointments(appointmentId?: string): Promise<void> {
  revalidatePath('/citas')
  revalidatePath('/inicio')
  revalidatePath('/mensajes')
  revalidatePath('/clientes/[id]', 'page')
  if (appointmentId) revalidatePath(`/citas/${appointmentId}`)
}

export async function scheduleAppointmentAction(
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const customerId = await optional(fd, 'customerId')
    const sellerId = await optional(fd, 'sellerId')
    const venueId = await optional(fd, 'venueId')
    const duration = await optional(fd, 'durationMin')
    const interestDate = await optional(fd, 'interestDate')
    const notes = await optional(fd, 'notes')
    const overlapOverrideReason = await optional(fd, 'overlapOverrideReason')
    const result = await scheduleAppointment(ctx, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      ...(customerId
        ? { customerId }
        : {
            newCustomer: {
              name: String(fd.get('customerName') ?? ''),
              phone: String(fd.get('customerPhone') ?? ''),
            },
          }),
      kind: fd.get('kind') === 'CALL' ? 'CALL' : 'VISIT',
      date: String(fd.get('date') ?? ''),
      time: String(fd.get('time') ?? ''),
      ...(sellerId ? { sellerId } : {}),
      ...(venueId ? { venueId } : {}),
      ...(duration ? { durationMin: Number(duration) } : {}),
      ...(interestDate ? { interestDate } : {}),
      ...(notes ? { notes } : {}),
      ...(overlapOverrideReason ? { overlapOverrideReason } : {}),
    })
    await revalidateAppointments(result.appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
