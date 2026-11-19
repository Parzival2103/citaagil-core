import type { Ctx } from '@/lib/authz'
import { eventsService } from '@/modules/events/service'
import type { UpdateNonMonetaryInput } from '@/modules/events/schemas'
import { compact, dateChange, textChange, timeLabel } from './event-changes'
import { notifyEventChangedInTx } from './system-notify'

/**
 * Datos del evento (fecha de interés, horario, asistentes, tipo, notas). Avisa al grupo solo si
 * cambió la fecha, el horario o los asistentes (D-5); notas y tipo no avisan.
 */
export async function updateEventData(
  ctx: Ctx,
  id: string,
  raw: UpdateNonMonetaryInput,
): Promise<void> {
  await eventsService.updateNonMonetary(ctx, id, raw, {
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
