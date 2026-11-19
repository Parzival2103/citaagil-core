import { actorId, actorLabel, authorize, inScope, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { assertNotPastDate } from '@/lib/past-date'
import { audit } from '@/modules/audit/service'
import { assertStatus, lockEventInScope, stateChanged } from '@/modules/events/lock'
import { periodFor, slotTimesFor } from '@/modules/scheduling/period'
import {
  parseInput,
  rescheduleEventSchema,
  type RescheduleEventInput,
} from '@/modules/scheduling/schemas'
import { schedulingService } from '@/modules/scheduling/service'
import { lockVenue } from '@/modules/venues/lock'
import { compact, dateChange, textChange, timeLabel } from './event-changes'
import { withInlineExpiry } from './inline-expiry'
import { notifyEventChangedInTx } from './system-notify'

export type RescheduleEventResult = {
  eventId: string
  venueId: string
  eventDate: string
  start: string
  end: string
}

export async function rescheduleEvent(
  ctx: Ctx,
  eventId: string,
  raw: RescheduleEventInput,
): Promise<RescheduleEventResult> {
  authorize(ctx, 'event.manage')
  const input = parseInput(rescheduleEventSchema, raw)
  // Alcance destino (CA-5 d); el de origen se comprueba bajo el candado.
  if (!inScope(ctx, input.venueId)) throw new ForbiddenError('Este salón está fuera de tu alcance')
  return withInlineExpiry(
    ctx,
    'inline:event.reschedule',
    () =>
      withTx(async (tx) => {
        // §5.5: candado y alcance antes de la idempotencia (la repetición se re-autoriza).
        const locked = await lockEventInScope(tx, ctx, eventId)
        const { data } = await withIdempotency(
          tx,
          {
            scope: 'event.reschedule',
            key: input.idempotencyKey,
            actorId: actorId(ctx),
            request: {
              eventId,
              venueId: input.venueId,
              eventDate: input.eventDate,
              startLocal: input.startLocal ?? null,
              endLocal: input.endLocal ?? null,
              endsNextDay: input.endsNextDay,
            },
          },
          async (): Promise<RescheduleEventResult> => {
            assertStatus(locked, ['HOLD', 'CONFIRMED'])
            const before = await tx.event.findUniqueOrThrow({
              where: { id: eventId },
              select: {
                venueId: true,
                eventDate: true,
                startLocal: true,
                endLocal: true,
                endsNextDay: true,
                timeZone: true,
                holdExpiresAt: true,
              },
            })
            const beforeVenue = await tx.venue.findUnique({
              where: { id: before.venueId },
              select: { name: true },
            })
            // D-A (2026-10-16): un apartado vencido ya no bloquea (P-03); moverlo daría un éxito que
            // el cron deshace al minuto. P/A lo extienden primero.
            if (
              locked.status === 'HOLD' &&
              before.holdExpiresAt !== null &&
              before.holdExpiresAt <= new Date()
            ) {
              throw new ConflictError('HOLD_EXPIRED', 'El apartado venció; extiéndelo primero')
            }
            // Hallazgo 22: reprogramar es elegir un día nuevo; no puede ser uno que ya pasó.
            assertNotPastDate(input.eventDate, before.timeZone, new Date())
            await lockVenue(tx, input.venueId, 'share')
            const venue = await tx.venue.findUnique({ where: { id: input.venueId } })
            if (!venue || venue.archivedAt) throw new NotFoundError('Salón')
            const company = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
            const times = slotTimesFor(venue.occupancyMode, input)
            const period = periodFor(venue, {
              date: input.eventDate,
              ...times,
              timeZone: company.timeZone,
            })
            // FK diferida (Task 1): primero el evento, después la ocupación (salón + periodo) en una
            // sola sentencia. Si la exclusión falla, la transacción entera hace rollback.
            const updated = await tx.event.updateMany({
              where: { id: eventId, status: locked.status },
              data: {
                venueId: venue.id,
                eventDate: input.eventDate,
                ...times,
                timeZone: company.timeZone,
              },
            })
            if (updated.count !== 1) throw stateChanged()
            await schedulingService.moveEventOccupancy(tx, {
              eventId,
              venueId: venue.id,
              period,
              label: { venueName: venue.name, date: input.eventDate },
            })
            await audit.record(tx, {
              actorId: actorId(ctx),
              actorLabel: actorLabel(ctx),
              action: 'event.reschedule',
              entity: 'Event',
              entityId: eventId,
              before,
              after: {
                venueId: venue.id,
                eventDate: input.eventDate,
                ...times,
                start: period.start,
                end: period.end,
              },
            })
            await notifyEventChangedInTx(
              tx,
              ctx,
              eventId,
              compact([
                dateChange(before.eventDate, input.eventDate),
                textChange(
                  'time',
                  timeLabel(before.startLocal, before.endLocal),
                  timeLabel(times.startLocal, times.endLocal),
                ),
                textChange('venue', beforeVenue?.name ?? null, venue.name),
              ]),
            )
            return {
              eventId,
              venueId: venue.id,
              eventDate: input.eventDate,
              start: period.start.toISOString(),
              end: period.end.toISOString(),
            }
          },
        )
        return data
      }),
    eventId,
  )
}
