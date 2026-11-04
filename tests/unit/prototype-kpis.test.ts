import { describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { ownerOnly, prototypesAllowed, showVenueSelect } from '@/modules/prototypes/access'
import { octoberKpis } from '@/modules/prototypes/kpis'

describe('octoberKpis', () => {
  it('octubre completo', () => {
    const k = octoberKpis('todos')
    expect(k.events).toBe(5)
    expect(k.collected).toBe(13900000n)
    expect(k.pending).toBe(32790000n)
    expect(k.expenses).toBe(480000n)
    expect(k.net).toBe(13420000n)
    expect(k.commissions).toBe(1)
    expect(k.expiredHolds).toBe(1)
    expect(k.depositsToReturn).toBe(0)
  })
  it('el gasto de jardinería no entra en Roble', () => {
    expect(octoberKpis('roble').expenses).toBe(0n)
  })
})

describe('acceso del prototipo', () => {
  it('un solo salón no muestra el selector', () => {
    expect(showVenueSelect(1)).toBe(false)
    expect(showVenueSelect(2)).toBe(true)
  })
  it('solo dev sirve prototipos', () => {
    expect(prototypesAllowed('production')).toBe(false)
    expect(prototypesAllowed('rehearsal')).toBe(false)
    expect(prototypesAllowed('dev')).toBe(true)
  })
  it('solo el propietario pasa ownerOnly', () => {
    const owner: Ctx = {
      actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' },
      venueIds: 'ALL',
    }
    const admin: Ctx = {
      actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' },
      venueIds: ['v'],
    }
    const seller: Ctx = {
      actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' },
      venueIds: ['v'],
    }
    const system: Ctx = { actor: { kind: 'system', name: 'cron' }, venueIds: 'ALL' }
    expect(ownerOnly(owner)).toBe(true)
    expect(ownerOnly(admin)).toBe(false)
    expect(ownerOnly(seller)).toBe(false)
    expect(ownerOnly(system)).toBe(false)
  })
})
