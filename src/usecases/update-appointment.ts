import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { assertAppointmentAccess } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import {
  updateAppointmentSchema,
  type UpdateAppointmentInput,
} from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { venuesQueries } from '@/modules/venues/queries'
import { assertEligibleSeller } from './appointment-checks'
import { notScheduled } from './reschedule-appointment'

/** Decisión 18 de V5: tipo, salón, fecha de interés y notas, sin tocar versión ni avisos. */
export async function updateAppointment(
  ctx: Ctx,
  appointmentId: string,
  raw: UpdateAppointmentInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.write')
  assertArea(currentPlan().name, 'appointments')
  const input = parseInput(updateAppointmentSchema, raw)
  if (input.venueId) await venuesQueries.getInScope(ctx, input.venueId)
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
        scope: 'appointment.update',
        key: idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: { appointmentId, ...request },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        if (input.venueId && input.venueId !== appt.venueId) {
          await assertEligibleSeller(tx, ctx, appt.sellerId, input.venueId)
        }
        await appointmentsService.update(tx, appt.id, {
          kind: input.kind,
          venueId: input.venueId,
          interestDate: input.interestDate,
          notes: input.notes,
        })
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.update',
          entity: 'Appointment',
          entityId: appt.id,
          before: {
            kind: appt.kind,
            venueId: appt.venueId,
            interestDate: appt.interestDate,
            notes: appt.notes,
          },
          after: request,
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
