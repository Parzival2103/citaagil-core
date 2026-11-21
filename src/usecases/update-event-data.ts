import type { Ctx } from '@/lib/authz'
import { eventsService } from '@/modules/events/service'
import type { UpdateNonMonetaryInput } from '@/modules/events/schemas'
import { assertVenueDateFree } from './assert-venue-date-free'
import { compact, dateChange, textChange, timeLabel } from './event-changes'
import { notifyEventChangedInTx } from './system-notify'

/**
 * Datos del evento (fecha de interés, horario, asistentes, tipo, notas). Avisa al grupo solo si
 * cambió la fecha, el horario o los asistentes (D-5); notas y tipo no avisan.
 *
 * Si la «Fecha de interés» cambia de verdad, aplica la misma regla de «fecha tomada» que la reserva
 * nueva (D-04, EVT-RN-18, L-0005): el salón del evento no puede tener ya en esa fecha otro evento
 * vivo ni un bloqueo. Va después de la comprobación de día pasado, bajo el candado del evento y
 * antes de escribir (y de encolar el aviso); el propio evento no cuenta. `authorize`, el alcance
 * del salón y las reglas de estado y rol (I-02b) siguen en `eventsService`.
 */
export async function updateEventData(
  ctx: Ctx,
  id: string,
  raw: UpdateNonMonetaryInput,
): Promise<void> {
  await eventsService.updateNonMonetary(ctx, id, raw, {
    async beforeDateChange(tx, event, newDate) {
      // El alcance ya lo comprobó `lockEventInScope`. Se lee el salón del evento tal cual (aunque
      // esté archivado, y con la `tx`): cambiar la fecha de un borrador no debe fallar por eso.
      const venue = await tx.venue.findUniqueOrThrow({ where: { id: event.venueId } })
      await assertVenueDateFree({
        venue,
        date: newDate,
        timeZone: event.timeZone,
        excludeEventId: event.id,
        tx,
      })
    },
    afterUpdate: (tx, before, after) =>
      notifyEventChangedInTx(
        tx,
        ctx,
        id,
        compact([
          dateChange(before.eventDate, after.eventDate),
          textChange(
            'time',
            timeLabel(before.startLocal, before.endLocal),
            timeLabel(after.startLocal, after.endLocal),
          ),
          textChange('attendees', String(before.attendees ?? '—'), String(after.attendees ?? '—')),
        ]),
      ),
  })
}
