import { describe, expect, it } from 'vitest'
import { venueStepBuffers, venueStepFromForm } from '@/app/(onboarding)/empezar/salon/parse'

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

describe('venueStepFromForm sin campos de montaje', () => {
  it('día completo sin bufferBeforeMin ni bufferAfterMin: vale 0', () => {
    const v = venueStepFromForm(
      form([
        ['name', 'Jardín'],
        ['capacity', '150'],
        ['occupancyMode', 'FULL_DAY'],
      ]),
    )
    expect(v.bufferBeforeMin).toBe(0)
    expect(v.bufferAfterMin).toBe(0)
  })
})

describe('venueStepBuffers (valor de fábrica del paso Salón)', () => {
  it('sin salón: 0 y 0, no 120', () => {
    expect(venueStepBuffers(null)).toEqual({ bufferBeforeMin: 0, bufferAfterMin: 0 })
    expect(venueStepBuffers(undefined)).toEqual({ bufferBeforeMin: 0, bufferAfterMin: 0 })
  })
  it('con salón: conserva los minutos ya guardados', () => {
    expect(venueStepBuffers({ bufferBeforeMin: 60, bufferAfterMin: 30 })).toEqual({
      bufferBeforeMin: 60,
      bufferAfterMin: 30,
    })
  })
})
