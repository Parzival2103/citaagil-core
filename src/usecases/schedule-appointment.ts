import { actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Tx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertNotPastDate } from '@/lib/past-date'
import { assertArea, currentPlan } from '@/lib/plan'
import { localToInstant } from '@/lib/time'
import { audit } from '@/modules/audit/service'
import { lockSellers } from '@/modules/appointments/lock'
import {
  scheduleAppointmentSchema,
  type ScheduleAppointmentInput,
} from '@/modules/appointments/schemas'
import { appointmentsService } from '@/modules/appointments/service'
import { customersService } from '@/modules/customers/service'
import { REMINDER_KEYS } from '@/modules/notifications/domain/schedule'
import { parseInput } from '@/modules/scheduling/schemas'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { assertEligibleSeller, overlapError, overlapFor } from './appointment-checks'
import { queueMessagesInTx } from './appointment-messages'
import { notificationsOn } from './notifications-module'

async function resolveCustomer(
  tx: Tx,
  ctx: Ctx,
  input: {
    customerId?: string | undefined
    newCustomer?: { name: string; phone: string } | undefined
  },
): Promise<string> {
  if (input.customerId) {
    const found = await tx.customer.findUnique({ where: { id: input.customerId } })
    if (!found || found.archivedAt) throw new NotFoundError('Cliente')
    return found.id
  }
  const { name, phone } = input.newCustomer!
  const taken = await tx.customer.findFirst({
    where: { phone, archivedAt: null },
    select: { id: true },
  })
  if (taken) {
    throw new ConflictError(
      'CUSTOMER_PHONE_EXISTS',
      'Ya existe un cliente con ese teléfono. Elígelo en la lista.',
    )
  }
  return (await customersService.createInTx(tx, ctx, { name, phone })).id
}

/** §5.4 `scheduleAppointment`: advisory lock → idempotencia → solapamiento → cita → avisos → auditoría. */
export async function scheduleAppointment(
  ctx: Ctx,
  raw: ScheduleAppointmentInput,
): Promise<{ appointmentId: string }> {
  authorize(ctx, 'appointment.write')
  assertArea(currentPlan().name, 'appointments')
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const input = parseInput(scheduleAppointmentSchema, raw)
  const sellerId = input.sellerId ?? actor.id
  if (sellerId !== actor.id || input.overlapOverrideReason) authorize(ctx, 'appointment.manage')
  if (input.venueId) await venuesQueries.getInScope(ctx, input.venueId)
  const [company, settings] = await Promise.all([
    settingsQueries.getCompany(),
    settingsQueries.getSettings(ctx),
  ])
  // Decisión 16: la zona de la empresa se congela en la cita.
  const timeZone = company.timeZone
  const startsAt = localToInstant(input.date, input.time, timeZone)
  const durationMin = input.durationMin ?? settings.appointmentDefaultDurationMin
  const { idempotencyKey, ...request } = input

  return withTx(async (tx) => {
    await lockSellers(tx, [sellerId])
    const { data } = await withIdempotency(
      tx,
      { scope: 'appointment.schedule', key: idempotencyKey, actorId: actor.id, request },
      async () => {
        // Hallazgo 22: antes de insertar nada, la cita no empieza en un día que ya pasó (hoy sí).
        // Dentro de la idempotencia: un reintento con la misma llave pasada la medianoche recibe
        // el resultado original, no un VALIDATION.
        assertNotPastDate(input.date, timeZone, new Date())
        if (sellerId !== actor.id)
          await assertEligibleSeller(tx, ctx, sellerId, input.venueId ?? null)
        const customerId = await resolveCustomer(tx, ctx, input)
        const hit = await overlapFor(tx, { sellerId, startsAt, durationMin })
        if (hit && !input.overlapOverrideReason) throw overlapError(hit)
        const overrideReason = hit ? (input.overlapOverrideReason ?? null) : null
        const appt = await appointmentsService.create(tx, {
          customerId,
          venueId: input.venueId ?? null,
          sellerId,
          startsAt,
          durationMin,
          kind: input.kind,
          interestDate: input.interestDate ?? null,
          notes: input.notes ?? null,
          overlapOverrideReason: overrideReason,
          timeZone,
          createdById: actor.id,
        })
        if (await notificationsOn()) await queueMessagesInTx(tx, appt, REMINDER_KEYS, new Date())
        await audit.record(tx, {
          actorId: actor.id,
          actorLabel: actorLabel(ctx),
          action: 'appointment.schedule',
          entity: 'Appointment',
          entityId: appt.id,
          after: {
            customerId,
            venueId: appt.venueId,
            sellerId,
            startsAt,
            durationMin,
            kind: appt.kind,
          },
          ...(overrideReason ? { reason: overrideReason } : {}),
        })
        return { appointmentId: appt.id }
      },
    )
    return data
  })
}
