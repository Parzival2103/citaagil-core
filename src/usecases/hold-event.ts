import { z } from 'zod'
import { actorId, actorLabel, authorize, can, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ForbiddenError, ValidationError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertNotPastDate } from '@/lib/past-date'
import { currentPlan } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { paymentInputSchema, toPaymentDraft } from '@/modules/payments/schemas'
import { periodFor, slotTimesFor } from '@/modules/scheduling/period'
import { holdEventSchema, parseInput, reasonSchema } from '@/modules/scheduling/schemas'
import { schedulingService } from '@/modules/scheduling/service'
import { lockVenue } from '@/modules/venues/lock'
import { withInlineExpiry } from './inline-expiry'
import { postPaymentInTx, type PostedPayment } from './post-payment'

export type HoldEventResult = {
  eventId: string
  holdExpiresAt: string | null
  start: string
  end: string
  payment: PostedPayment | null
}

/** Re-apartar desde `EXPIRED` es la misma transición (§3.2), no un caso de uso aparte. */
const HOLDABLE = ['DRAFT', 'QUOTED', 'EXPIRED'] as const

/** "Apartar y abonar" / "Re-apartar y abonar" (D-15): el esquema vive aquí porque `scheduling` no
 * puede importar `payments`. */
const holdRequestSchema = holdEventSchema.extend({
  reason: reasonSchema.optional(),
  payment: paymentInputSchema.optional(),
})
export type HoldEventRequest = z.input<typeof holdRequestSchema>

export async function holdEvent(
  ctx: Ctx,
  eventId: string,
  raw: HoldEventRequest,
): Promise<HoldEventResult> {
  authorize(ctx, 'event.hold')
  const input = parseInput(holdRequestSchema, raw)
  const draft = input.payment
    ? toPaymentDraft(input.payment, { skipProof: currentPlan().name === 'starter' })
    : null
  return withInlineExpiry(ctx, 'inline:event.hold', () =>
    withTx(async (tx) => {
      // §5.5: el candado y el alcance van antes de la idempotencia, así la repetición de una clave
      // vuelve a comprobar que el actor actual puede tocar este evento.
      const locked = await lockEventInScope(tx, ctx, eventId)
      const { data } = await withIdempotency(
        tx,
        {
          scope: 'event.hold',
          key: input.idempotencyKey,
          actorId: actorId(ctx),
          request: {
            eventId,
            startLocal: input.startLocal ?? null,
            endLocal: input.endLocal ?? null,
            endsNextDay: input.endsNextDay,
            reason: input.reason ?? null,
            payment: draft,
          },
        },
        async (): Promise<HoldEventResult> => {
          assertStatus(locked, HOLDABLE)
          if (draft && locked.status === 'EXPIRED') {
            // §4.3: re-apartar con abono es de P/A, con motivo.
            if (!can(ctx, 'event.manage'))
              throw new ForbiddenError('Re-apartar con abono lo hace un administrador')
            if (!input.reason) throw new ValidationError('Escribe el motivo', 'reason')
          }
          // Un archivado concurrente no debe colarse entre leer el salón y ocuparlo.
          await lockVenue(tx, locked.venueId, 'share')
          const event = await tx.event.findUniqueOrThrow({
            where: { id: eventId },
            include: { venue: true },
          })
          if (event.venue.archivedAt)
            throw new ValidationError('El salón está archivado', 'venueId')
          // Hallazgo 22: no se aparta un día que ya pasó (zona congelada del evento).
          assertNotPastDate(event.eventDate, event.timeZone, new Date())
          const company = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
          const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
          const times = slotTimesFor(event.venue.occupancyMode, input)
          // Zona y buffers vigentes al escribir (§5.3); quedan congelados en `period`.
          const period = periodFor(event.venue, {
            date: event.eventDate,
            ...times,
            timeZone: company.timeZone,
          })
          await schedulingService.insertEventOccupancy(tx, {
            eventId,
            venueId: event.venueId,
            period,
            createdById: actorId(ctx),
            label: { venueName: event.venue.name, date: event.eventDate },
          })
          const now = new Date()
          const holdExpiresAt = new Date(now.getTime() + settings.holdHours * 3_600_000)
          const updated = await tx.event.updateMany({
            where: { id: eventId, status: locked.status },
            data: { status: 'HOLD', holdExpiresAt, ...times, timeZone: company.timeZone },
          })
          if (updated.count !== 1) throw stateChanged()
          // D-23: la primera ocupación real de la instalación congela la zona horaria.
          await tx.company.updateMany({
            where: { id: 1, timeZoneLockedAt: null },
            data: { timeZoneLockedAt: now },
          })
          await audit.record(tx, {
            actorId: actorId(ctx),
            actorLabel: actorLabel(ctx),
            action: 'event.hold',
            entity: 'Event',
            entityId: eventId,
            before: { status: locked.status },
            after: { status: 'HOLD', holdExpiresAt, start: period.start, end: period.end },
            ...(input.reason ? { reason: input.reason } : {}),
          })
          const payment = draft ? await postPaymentInTx(tx, ctx, eventId, draft) : null
          return {
            eventId,
            holdExpiresAt: payment?.confirmed ? null : holdExpiresAt.toISOString(),
            start: period.start.toISOString(),
            end: period.end.toISOString(),
            payment,
          }
        },
      )
      return data
    }),
  )
}
