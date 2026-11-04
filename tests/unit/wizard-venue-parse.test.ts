import { describe, expect, it } from 'vitest'
import { venueStepFromForm } from '@/app/(onboarding)/empezar/salon/parse'

function form(entries: [string, string][]): FormData {
  const fd = new FormData()
  for (const [k, v] of entries) fd.append(k, v)
  return fd
}

describe('venueStepFromForm', () => {
  it('día completo: sin turnos y sin campos de anticipo', () => {
    const v = venueStepFromForm(
      form([
        ['name', 'Jardín'],
        ['capacity', '150'],
        ['occupancyMode', 'FULL_DAY'],
        ['bufferBeforeMin', '0'],
        ['bufferAfterMin', '0'],
      ]),
    )
    expect(v).toEqual({
      name: 'Jardín',
      capacity: 150,
      occupancyMode: 'FULL_DAY',
      shifts: [],
      bufferBeforeMin: 0,
      bufferAfterMin: 0,
    })
    expect('depositRuleType' in v).toBe(false)
  })
  it('por turnos: lee los turnos', () => {
    const v = venueStepFromForm(
      form([
        ['name', 'Jardín'],
        ['capacity', '80'],
        ['occupancyMode', 'SHIFTS'],
        ['shiftName', 'Tarde'],
        ['shiftStart', '14:00'],
        ['shiftEnd', '20:00'],
        ['bufferBeforeMin', '60'],
        ['bufferAfterMin', '30'],
      ]),
    )
    expect(v.shifts).toEqual([{ name: 'Tarde', start: '14:00', end: '20:00', endsNextDay: false }])
    expect(v.bufferBeforeMin).toBe(60)
  })
  it('capacidad vacía vale 0', () => {
    expect(
      venueStepFromForm(
        form([
          ['name', 'X'],
          ['occupancyMode', 'FULL_DAY'],
        ]),
      ).capacity,
    ).toBe(0)
  })
})
