import { ValidationError } from '@/lib/errors'
import { parseMoney } from '@/lib/money'
import type { VenueInput } from '@/modules/venues/schemas'

function percentToBps(fd: FormData, name: string, errorField: string): number {
  const raw = String(fd.get(name) ?? '').trim()
  if (raw === '') throw new ValidationError('Indica el porcentaje', errorField)
  if (!/^\d+$/.test(raw)) {
    throw new ValidationError('El porcentaje debe ser un número entero', errorField)
  }
  const pct = Number(raw)
  if (pct < 0 || pct > 100) {
    throw new ValidationError('El porcentaje debe estar entre 0 y 100', errorField)
  }
  return pct * 100
}

export function depositFromForm(fd: FormData): {
  depositRuleType: 'PERCENT' | 'FIXED' | null
  depositRuleValue: string | null
} {
  const choice = String(fd.get('depositChoice') ?? '')
  if (choice === 'company') {
    return { depositRuleType: null, depositRuleValue: null }
  }
  if (choice === 'PERCENT') {
    const bps = percentToBps(fd, 'depositPercent', 'depositRuleValue')
    return { depositRuleType: 'PERCENT', depositRuleValue: String(bps) }
  }
  if (choice === 'FIXED') {
    try {
      const cents = parseMoney(String(fd.get('depositAmount') ?? ''))
      return { depositRuleType: 'FIXED', depositRuleValue: cents.toString() }
    } catch (e) {
      if (e instanceof ValidationError) {
        throw new ValidationError(e.message, 'depositRuleValue')
      }
      throw e
    }
  }
  throw new ValidationError('Tipo de anticipo inválido', 'depositRuleValue')
}

export function shiftsFromForm(fd: FormData): {
  name: string
  start: string
  end: string
  endsNextDay: boolean
}[] {
  const names = fd.getAll('shiftName').map(String)
  const starts = fd.getAll('shiftStart').map(String)
  const ends = fd.getAll('shiftEnd').map(String)
  const nextIndices = new Set(fd.getAll('shiftNext').map(String))
  return names.map((name, i) => ({
    name,
    start: starts[i] ?? '',
    end: ends[i] ?? '',
    endsNextDay: nextIndices.has(String(i)),
  }))
}

export function venueFromForm(fd: FormData): VenueInput {
  const occupancyMode = String(fd.get('occupancyMode') ?? 'FULL_DAY') as
    | 'FULL_DAY'
    | 'SHIFTS'
    | 'TIME_RANGE'
  const shifts = occupancyMode === 'SHIFTS' ? shiftsFromForm(fd) : []
  return {
    name: String(fd.get('name') ?? ''),
    capacity: Number(fd.get('capacity') ?? 0),
    occupancyMode,
    shifts,
    bufferBeforeMin: Number(fd.get('bufferBeforeMin') ?? 0),
    bufferAfterMin: Number(fd.get('bufferAfterMin') ?? 0),
    ...depositFromForm(fd),
  }
}
