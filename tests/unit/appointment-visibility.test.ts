import { describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { appointmentVisibility } from '@/modules/appointments/access'

const sellerA: Ctx = {
  actor: { kind: 'user', id: 'a', role: 'SELLER', name: 'Ana' },
  venueIds: ['v1'],
}
const sellerB: Ctx = {
  actor: { kind: 'user', id: 'b', role: 'SELLER', name: 'Bea' },
  venueIds: ['v1'],
}

describe('appointmentVisibility (D-34, D-7)', () => {
  it('el asignado ve el detalle y el compañero del salón ve la fila', () => {
    const appt = { venueId: 'v1', sellerId: 'a' }
    expect(appointmentVisibility(sellerA, appt, true)).toBe('full')
    expect(appointmentVisibility(sellerB, appt, true)).toBe('row')
  })

  it('fuera de alcance no es fila', () => {
    expect(appointmentVisibility(sellerB, { venueId: 'v1', sellerId: 'a' }, false)).toBe('none')
  })

  it('una cita sin salón usa el alcance ya resuelto', () => {
    const call = { venueId: null, sellerId: 'a' }
    expect(appointmentVisibility(sellerA, call, true)).toBe('full')
    expect(appointmentVisibility(sellerB, call, true)).toBe('row')
    expect(appointmentVisibility(sellerB, call, false)).toBe('none')
  })
})
