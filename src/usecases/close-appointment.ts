import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ConflictError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { assertAppointmentAccess } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import { closeAppointmentSchema, type CloseAppointmentInput } from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { notificationsService } from '@/modules/notifications/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { notScheduled } from './reschedule-appointment'

/** Decisión 6 de V5: `DONE` / `NO_SHOW` desde la hora de inicio; motivo `APPOINTMENT_CLOSED`. */
export async function closeAppointment(
  ctx: Ctx,
  appointmentId: string,
  raw: CloseAppointmentInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.write')
  assertArea(currentPlan().name, 'appointments')
  const input = parseInput(closeAppointmentSchema, raw)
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
        scope: 'appointment.close',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { appointmentId, outcome: input.outcome },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        const now = new Date()
        if (now.getTime() < appt.startsAt.getTime()) {
          throw new ConflictError(
            'APPOINTMENT_NOT_STARTED',
            'Podrás cerrarla cuando empiece la cita.',
          )
        }
        await appointmentsService.update(tx, appt.id, { status: input.outcome, closedAt: now })
        await notificationsService.supersede(tx, appt.id, 'APPOINTMENT_CLOSED', now)
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.close',
          entity: 'Appointment',
          entityId: appt.id,
          before: { status: appt.status },
          after: { status: input.outcome },
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
