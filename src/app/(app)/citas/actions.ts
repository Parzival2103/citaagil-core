'use server'

import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { cancelAppointment } from '@/usecases/cancel-appointment'
import { changeAppointmentSeller } from '@/usecases/change-appointment-seller'
import { closeAppointment } from '@/usecases/close-appointment'
import { rescheduleAppointment } from '@/usecases/reschedule-appointment'
import { scheduleAppointment } from '@/usecases/schedule-appointment'
import { updateAppointment } from '@/usecases/update-appointment'
import { formError } from '../form-error'
import { revalidateAppointments } from './revalidate'

/** Texto recortado o `undefined` si el campo viene vacío. */
export async function optional(fd: FormData, name: string): Promise<string | undefined> {
  const v = String(fd.get(name) ?? '').trim()
  return v ? v : undefined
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
    revalidateAppointments(result.appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function updateAppointmentAction(
  appointmentId: string,
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await updateAppointment(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      kind: fd.get('kind') === 'CALL' ? 'CALL' : 'VISIT',
      venueId: (await optional(fd, 'venueId')) ?? null,
      interestDate: (await optional(fd, 'interestDate')) ?? null,
      notes: (await optional(fd, 'notes')) ?? null,
    })
    revalidateAppointments(appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function rescheduleAppointmentAction(
  appointmentId: string,
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const duration = await optional(fd, 'durationMin')
    const override = await optional(fd, 'overlapOverrideReason')
    const result = await rescheduleAppointment(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      date: String(fd.get('date') ?? ''),
      time: String(fd.get('time') ?? ''),
      ...(duration ? { durationMin: Number(duration) } : {}),
      ...(override ? { overlapOverrideReason: override } : {}),
    })
    revalidateAppointments(appointmentId)
    return ok({ appointmentId: result.appointmentId })
  } catch (e) {
    return formError(e)
  }
}

export async function cancelAppointmentAction(
  appointmentId: string,
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await cancelAppointment(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateAppointments(appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function changeAppointmentSellerAction(
  appointmentId: string,
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const override = await optional(fd, 'overlapOverrideReason')
    const result = await changeAppointmentSeller(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      sellerId: String(fd.get('sellerId') ?? ''),
      reason: String(fd.get('reason') ?? ''),
      ...(override ? { overlapOverrideReason: override } : {}),
    })
    revalidateAppointments(appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function closeAppointmentAction(
  appointmentId: string,
  outcome: 'DONE' | 'NO_SHOW',
  fd: FormData,
): Promise<Result<{ appointmentId: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await closeAppointment(ctx, appointmentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      outcome,
    })
    revalidateAppointments(appointmentId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
