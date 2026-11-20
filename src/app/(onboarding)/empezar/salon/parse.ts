import { shiftsFromForm } from '@/app/(app)/(v0)/configuracion/salones/parse'
import type { VenueInput } from '@/modules/venues/schemas'

export function venueStepFromForm(fd: FormData): VenueInput {
  const occupancyMode = String(fd.get('occupancyMode') ?? 'FULL_DAY') as
    'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  return {
    name: String(fd.get('name') ?? ''),
    capacity: Number(fd.get('capacity') || 0),
    occupancyMode,
    shifts: occupancyMode === 'SHIFTS' ? shiftsFromForm(fd) : [],
    bufferBeforeMin: Number(fd.get('bufferBeforeMin') || 0),
    bufferAfterMin: Number(fd.get('bufferAfterMin') || 0),
  }
}

/**
 * Montaje y limpieza con que arranca el paso Salón: los del salón si ya existe, 0 si es nuevo.
 * En día completo no cuentan (CAL-RN-09), así que un salón nuevo no trae 120 de fábrica.
 */
export function venueStepBuffers(
  venue: { bufferBeforeMin: number; bufferAfterMin: number } | null | undefined,
): { bufferBeforeMin: number; bufferAfterMin: number } {
  return {
    bufferBeforeMin: venue?.bufferBeforeMin ?? 0,
    bufferAfterMin: venue?.bufferAfterMin ?? 0,
  }
}
