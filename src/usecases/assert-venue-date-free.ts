import { formatLongDate } from '@/lib/calendar-format'
import type { Tx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import type { LocalDate } from '@/lib/time'
import { schedulingQueries } from '@/modules/scheduling/queries'

/**
 * Regla común de «fecha tomada» (D-04, EVT-RN-03, EVT-RN-18): el borrador no ocupa, pero ni se crea
 * ni se mueve sobre una fecha que el salón ya tiene tomada. La usan `quickCapture` (reserva nueva)
 * y `updateEventData` (fecha de interés en Datos). Un solo texto de aviso, un solo lugar.
 * `excludeEventId`: el evento que se edita no cuenta contra sí mismo. `tx`: leer con esa transacción.
 */
export async function assertVenueDateFree(p: {
  venue: { id: string; name: string; occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE' }
  date: LocalDate
  timeZone: string
  excludeEventId?: string
  tx?: Tx
}): Promise<void> {
  const taken = await schedulingQueries.isVenueDateTaken({
    venueId: p.venue.id,
    date: p.date,
    occupancyMode: p.venue.occupancyMode,
    timeZone: p.timeZone,
    ...(p.excludeEventId ? { excludeEventId: p.excludeEventId } : {}),
    ...(p.tx ? { db: p.tx } : {}),
  })
  if (taken) {
    throw new ConflictError(
      'DATE_TAKEN',
      `${p.venue.name} ya está ocupado el ${formatLongDate(p.date)}. Elige otra fecha.`,
    )
  }
}
