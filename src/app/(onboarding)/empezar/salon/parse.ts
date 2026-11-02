import { shiftsFromForm } from '@/app/(app)/(v0)/configuracion/salones/parse'
import type { VenueInput } from '@/modules/venues/schemas'

export function venueStepFromForm(fd: FormData): VenueInput {
  const occupancyMode = String(fd.get('occupancyMode') ?? 'FULL_DAY') as
    | 'FULL_DAY'
    | 'SHIFTS'
    | 'TIME_RANGE'
  return {
    name: String(fd.get('name') ?? ''),
    capacity: Number(fd.get('capacity') || 0),
    occupancyMode,
    shifts: occupancyMode === 'SHIFTS' ? shiftsFromForm(fd) : [],
    bufferBeforeMin: Number(fd.get('bufferBeforeMin') || 0),
    bufferAfterMin: Number(fd.get('bufferAfterMin') || 0),
  }
}
