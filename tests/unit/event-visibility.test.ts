import { describe, expect, it } from 'vitest'
import { ForbiddenError } from '@/lib/errors'
import type { Ctx } from '@/lib/authz'
import { assertEventDetail, eventVisibility, scheduleTitle } from '@/modules/events/visibility'

const event = { venueId: 'v1', sellerId: 'seller-a' }
const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const adminIn: Ctx = {
  actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
  venueIds: ['v1'],
}
const adminOut: Ctx = {
  actor: { kind: 'user', id: 'a2', role: 'ADMIN', name: 'A2' },
  venueIds: ['v2'],
}
const assigned: Ctx = {
  actor: { kind: 'user', id: 'seller-a', role: 'SELLER', name: 'Ana' },
  venueIds: ['v1'],
}
const peer: Ctx = {
  actor: { kind: 'user', id: 'seller-b', role: 'SELLER', name: 'Bea' },
  venueIds: ['v1'],
}
const otherVenue: Ctx = {
  actor: { kind: 'user', id: 'seller-b', role: 'SELLER', name: 'Bea' },
  venueIds: ['v2'],
}
const system: Ctx = { actor: { kind: 'system', name: 'worker' }, venueIds: 'ALL' }

describe('eventVisibility (D-34)', () => {
  it('completo para propietario, administrador del salón, vendedor asignado y sistema', () => {
    expect(eventVisibility(owner, event)).toBe('full')
    expect(eventVisibility(adminIn, event)).toBe('full')
    expect(eventVisibility(assigned, event)).toBe('full')
    expect(eventVisibility(system, event)).toBe('full')
  })

  it('fila para el compañero del mismo salón', () => {
    expect(eventVisibility(peer, event)).toBe('row')
  })

  it('nada fuera del salón', () => {
    expect(eventVisibility(adminOut, event)).toBe('none')
    expect(eventVisibility(otherVenue, event)).toBe('none')
  })

  it('assertEventDetail deja pasar al asignado y rechaza al compañero', () => {
    expect(() => assertEventDetail(assigned, event)).not.toThrow()
    expect(() => assertEventDetail(system, event)).not.toThrow()
    expect(() => assertEventDetail(peer, event)).toThrow(ForbiddenError)
    try {
      assertEventDetail(peer, event)
    } catch (error) {
      expect((error as Error).message).toBe('No tienes permiso para esta acción')
    }
  })

  it('el título de la fila es el vendedor y el del detalle es el cliente', () => {
    expect(
      scheduleTitle({
        visibility: 'row',
        eventId: 'e',
        customerName: 'Cliente',
        sellerName: 'Ana',
        venueName: 'Salón',
        eventDate: '2026-12-02',
        status: 'HOLD',
        startLocal: null,
        endLocal: null,
        endsNextDay: false,
      }),
    ).toBe('Ana')
    expect(
      scheduleTitle({
        visibility: 'full',
        eventId: 'e',
        customerName: 'Cliente',
        sellerName: 'Ana',
        venueName: 'Salón',
        eventDate: '2026-12-02',
        status: 'HOLD',
        startLocal: null,
        endLocal: null,
        endsNextDay: false,
      }),
    ).toBe('Cliente')
  })
})
