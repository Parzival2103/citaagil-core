import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertNotPastDate } from '@/lib/past-date'
import { assertArea, currentPlan } from '@/lib/plan'
import { localToInstant } from '@/lib/time'
import { audit } from '@/modules/audit/service'
import { assertAppointmentAccess } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import {
  rescheduleAppointmentSchema,
  type RescheduleAppointmentInput,
} from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { RESCHEDULE_KEYS } from '@/modules/notifications/domain/schedule'
import { notificationsService } from '@/modules/notifications/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { overlapError, overlapFor } from './appointment-checks'
import { queueMessagesInTx } from './appointment-messages'
import { notificationsOn } from './notifications-module'

export function notScheduled(): ConflictError {
  return new ConflictError('APPOINTMENT_NOT_SCHEDULED', 'La cita ya no está programada.')
}

/** §5.4 / §8.1: sube `scheduleVersion`, sustituye avisos y avisa la reprogramación (D-21). */
export async function rescheduleAppointment(
  ctx: Ctx,
  appointmentId: string,
  raw: RescheduleAppointmentInput,
): Promise<{ appointmentId: string; scheduleVersion: number }> {
  authorize(ctx, 'appointment.write')
  assertArea(currentPlan().name, 'appointments')
  const input = parseInput(rescheduleAppointmentSchema, raw)
  if (input.overlapOverrideReason) authorize(ctx, 'appointment.manage')
  const seen = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: { sellerId: true },
  })
  if (!seen) throw new NotFoundError('Cita')
  const { idempotencyKey, ...request } = input

  return withTx(async (tx) => {
    await lockSellers(tx, [seen.sellerId])
    const appt = await lockAppointment(tx, appointmentId)
    if (appt.sellerId !== seen.sellerId) throw appointmentChanged()
    await assertAppointmentAccess(tx, ctx, appt)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'appointment.reschedule',
        key: idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { appointmentId, ...request },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        // Hallazgo 22: reprogramar es elegir un día nuevo; no puede ser uno que ya pasó.
        assertNotPastDate(input.date, appt.timeZone, new Date())
        const startsAt = localToInstant(input.date, input.time, appt.timeZone)
        const durationMin = input.durationMin ?? appt.durationMin
        const hit = await overlapFor(tx, {
          id: appt.id,
          sellerId: appt.sellerId,
          startsAt,
          durationMin,
        })
        if (hit && !input.overlapOverrideReason) throw overlapError(hit)
        const now = new Date()
        const scheduleVersion = appt.scheduleVersion + 1
        await appointmentsService.update(tx, appt.id, {
          startsAt,
          durationMin,
          scheduleVersion,
          ...(hit ? { overlapOverrideReason: input.overlapOverrideReason ?? null } : {}),
        })
        await notificationsService.supersede(tx, appt.id, 'RESCHEDULED', now)
        if (await notificationsOn()) {
          await queueMessagesInTx(
            tx,
            { id: appt.id, scheduleVersion, startsAt },
            RESCHEDULE_KEYS,
            now,
          )
        }
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.reschedule',
          entity: 'Appointment',
          entityId: appt.id,
          before: {
            startsAt: appt.startsAt,
            durationMin: appt.durationMin,
            scheduleVersion: appt.scheduleVersion,
          },
          after: { startsAt, durationMin, scheduleVersion },
          ...(hit && input.overlapOverrideReason ? { reason: input.overlapOverrideReason } : {}),
        })
        return { appointmentId: appt.id, scheduleVersion }
      },
    )
    return data
  })
}
