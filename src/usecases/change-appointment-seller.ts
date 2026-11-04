import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertArea, currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { assertAppointmentScope } from '@/modules/appointments/access'
import { appointmentChanged, lockAppointment, lockSellers } from '@/modules/appointments/lock'
import {
  changeAppointmentSellerSchema,
  type ChangeAppointmentSellerInput,
} from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { assertEligibleSeller, overlapError, overlapFor } from './appointment-checks'
import { notScheduled } from './reschedule-appointment'

/**
 * §4.3: P/A con motivo. No crea mensajes: el aviso STAFF se resuelve al teléfono del vendedor
 * vigente en el momento de enviar (CA-19). Candados de ambos vendedores en orden de id.
 */
export async function changeAppointmentSeller(
  ctx: Ctx,
  appointmentId: string,
  raw: ChangeAppointmentSellerInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.manage')
  assertArea(currentPlan().name, 'appointments')
  const input = parseInput(changeAppointmentSellerSchema, raw)
  const seen = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: { sellerId: true },
  })
  if (!seen) throw new NotFoundError('Cita')
  return withTx(async (tx) => {
    await lockSellers(tx, [seen.sellerId, input.sellerId])
    const appt = await lockAppointment(tx, appointmentId)
    if (appt.sellerId !== seen.sellerId) throw appointmentChanged()
    await assertAppointmentScope(tx, ctx, appt)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'appointment.changeSeller',
        key: input.idempotencyKey,
        actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
        request: {
          appointmentId,
          sellerId: input.sellerId,
          reason: input.reason,
          overlapOverrideReason: input.overlapOverrideReason ?? null,
        },
      },
      async () => {
        if (appt.status !== 'SCHEDULED') throw notScheduled()
        if (input.sellerId === appt.sellerId) return { appointmentId: appt.id }
        await assertEligibleSeller(tx, ctx, input.sellerId, appt.venueId)
        const hit = await overlapFor(tx, {
          id: appt.id,
          sellerId: input.sellerId,
          startsAt: appt.startsAt,
          durationMin: appt.durationMin,
        })
        if (hit && !input.overlapOverrideReason) throw overlapError(hit)
        await appointmentsService.update(tx, appt.id, {
          sellerId: input.sellerId,
          ...(hit ? { overlapOverrideReason: input.overlapOverrideReason ?? null } : {}),
        })
        await audit.record(tx, {
          actorId: ctx.actor.kind === 'user' ? ctx.actor.id : null,
          actorLabel: actorLabel(ctx),
          action: 'appointment.changeSeller',
          entity: 'Appointment',
          entityId: appt.id,
          before: { sellerId: appt.sellerId },
          after: { sellerId: input.sellerId },
          reason: input.reason,
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
