import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { assertAppointmentAccess } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import {
  cancelAppointmentSchema,
  type CancelAppointmentInput,
} from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { notificationsService } from '@/modules/notifications/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { notScheduled } from './reschedule-appointment'

/** §3.5 / CA-7: cancela la cita y sus `PENDING`; lo ya enviado queda desactualizado. */
export async function cancelAppointment(
  ctx: Ctx,
  appointmentId: string,
  raw: CancelAppointmentInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.write')
  assertArea(currentPlan().name, 'appointments')
  const input = parseInput(cancelAppointmentSchema, raw)
  const seen = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: { sellerId: true },
  })
  if (!seen) throw new NotFoundError('Cita')
  return withTx(async (tx) => {
    await lockSellers(tx, [seen.sellerId])
    const appt = await lockAppointment(tx, appointmentId)
    if (appt.sellerId !== seen.sellerId) throw appointmentChanged()
    await assertAppointmentAccess(tx, ctx, appt)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'appointment.cancel',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { appointmentId, reason: input.reason },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        await appointmentsService.update(tx, appt.id, {
          status: 'CANCELLED',
          cancelReason: input.reason,
        })
        await notificationsService.supersede(tx, appt.id, 'APPOINTMENT_CANCELLED', new Date())
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.cancel',
          entity: 'Appointment',
          entityId: appt.id,
          before: { status: appt.status },
          after: { status: 'CANCELLED' },
          reason: input.reason,
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
