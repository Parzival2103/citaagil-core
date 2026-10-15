import { ValidationError } from '@/lib/errors'
import {
  addLocalDays,
  computePeriod,
  instantToLocal,
  type LocalDate,
  type LocalTime,
} from '@/lib/time'

export type Period = { start: Date; end: Date }
export type VenueTiming = {
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  bufferBeforeMin: number
  bufferAfterMin: number
}
export type Slot = {
  date: LocalDate
  startLocal: LocalTime | null
  endLocal: LocalTime | null
  endsNextDay: boolean
  timeZone: string
}
export type SlotTimes = Pick<Slot, 'startLocal' | 'endLocal' | 'endsNextDay'>

/** `SHIFTS` no tiene regla para elegir horario todavía (alcance V2, "Qué no hace"). */
export const SHIFTS_UNSUPPORTED = 'Este salón todavía no admite apartados ni bloqueos desde la app'

/**
 * Arma el `PeriodInput` de `computePeriod` (V0, `src/lib/time.ts`) desde el salón y el horario
 * pedido. No reimplementa la regla de día completo, buffers ni duración (I-02b).
 */
export function periodFor(venue: VenueTiming, slot: Slot): Period {
  if (venue.occupancyMode === 'SHIFTS') throw new ValidationError(SHIFTS_UNSUPPORTED, 'venueId')
  if (venue.occupancyMode === 'FULL_DAY') {
    return computePeriod({
      mode: 'FULL_DAY',
      eventDate: slot.date,
      timeZone: slot.timeZone,
      bufferBeforeMin: venue.bufferBeforeMin,
      bufferAfterMin: venue.bufferAfterMin,
    })
  }
  if (!slot.startLocal || !slot.endLocal) {
    throw new ValidationError(
      'Indica la hora de inicio y la hora de fin',
      slot.startLocal ? 'endLocal' : 'startLocal',
    )
  }
  return computePeriod({
    mode: 'TIME_RANGE',
    eventDate: slot.date,
    startLocal: slot.startLocal,
    endLocal: slot.endLocal,
    endsNextDay: slot.endsNextDay,
    timeZone: slot.timeZone,
    bufferBeforeMin: venue.bufferBeforeMin,
    bufferAfterMin: venue.bufferAfterMin,
  })
}

/** Horario que se guarda en el evento: en `FULL_DAY` (y `SHIFTS`) no hay horas. */
export function slotTimesFor(
  mode: VenueTiming['occupancyMode'],
  input: {
    startLocal?: string | undefined
    endLocal?: string | undefined
    endsNextDay?: boolean | undefined
  },
): SlotTimes {
  if (mode !== 'TIME_RANGE') return { startLocal: null, endLocal: null, endsNextDay: false }
  return {
    startLocal: input.startLocal ?? null,
    endLocal: input.endLocal ?? null,
    endsNextDay: input.endsNextDay ?? false,
  }
}

/** Fechas locales que toca `[start, end)`; sirve para pintar un bloqueo en cada día del mes. */
export function localDatesCovered(period: Period, timeZone: string): LocalDate[] {
  const first = instantToLocal(period.start, timeZone).date
  const last = instantToLocal(new Date(period.end.getTime() - 1), timeZone).date
  const dates: LocalDate[] = []
  for (let d = first; d <= last; d = addLocalDays(d, 1)) dates.push(d)
  return dates
}
