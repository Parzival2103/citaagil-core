import { describe, expect, it } from 'vitest'
import { readSlotTimes } from '@/app/(app)/slot-form'

function form(entries: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [k, v] of Object.entries(entries)) fd.set(k, v)
  return fd
}

describe('readSlotTimes', () => {
  it('sin campos de horario (FULL_DAY) no envía horas', () => {
    expect(readSlotTimes(form({ reason: 'x' }))).toEqual({ endsNextDay: false })
  })
  it('lee hora de inicio, hora de fin y cruce de medianoche', () => {
    expect(
      readSlotTimes(form({ startLocal: '20:00', endLocal: '02:00', endsNextDay: '1' })),
    ).toEqual({ startLocal: '20:00', endLocal: '02:00', endsNextDay: true })
  })
})
