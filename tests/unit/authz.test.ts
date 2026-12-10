import { describe, expect, it } from 'vitest'
import { authorize, can, inScope, scopeFilter, systemCtx, type Ctx } from '@/lib/authz'
import { ForbiddenError } from '@/lib/errors'

const owner: Ctx = { actor: { kind: 'user', id: 'o', role: 'OWNER', name: 'O' }, venueIds: 'ALL' }
const admin: Ctx = { actor: { kind: 'user', id: 'a', role: 'ADMIN', name: 'A' }, venueIds: ['v1'] }
const seller: Ctx = {
  actor: { kind: 'user', id: 's', role: 'SELLER', name: 'S' },
  venueIds: ['v1'],
}

describe('authz', () => {
  it('system.landing solo para el actor de sistema', () => {
    expect(can(systemCtx('cli:landing', 'ana'), 'system.landing')).toBe(true)
    expect(can(owner, 'system.landing')).toBe(false)
  })
  it('system.templates solo para el actor de sistema', () => {
    expect(can(systemCtx('cli:templates', 'ana'), 'system.templates')).toBe(true)
    expect(can(owner, 'system.templates')).toBe(false)
  })
  it('system.import solo para el actor de sistema', () => {
    expect(can(systemCtx('cli:import', 'ana'), 'system.import')).toBe(true)
    expect(can(owner, 'system.import')).toBe(false)
  })
  it('rol define acciones', () => {
    expect(can(owner, 'settings.manage')).toBe(true)
    expect(can(admin, 'settings.manage')).toBe(false)
    expect(can(admin, 'venue.block')).toBe(true)
    expect(can(seller, 'venue.block')).toBe(false)
    expect(can(seller, 'customer.write')).toBe(true)
    expect(can(seller, 'customer.update')).toBe(false)
    expect(can(admin, 'customer.update')).toBe(true)
    expect(can(owner, 'customer.update')).toBe(true)
  })
  it('citas: V las propias, A+ las de otros; solo P edita plantillas (V5)', () => {
    expect(can(seller, 'appointment.write')).toBe(true)
    expect(can(seller, 'appointment.manage')).toBe(false)
    expect(can(admin, 'appointment.manage')).toBe(true)
    expect(can(seller, 'message.manage')).toBe(false)
    expect(can(admin, 'template.manage')).toBe(false)
    expect(can(owner, 'template.manage')).toBe(true)
    expect(can(systemCtx('worker:reminders'), 'appointment.write')).toBe(false)
  })
  it('solo el propietario conecta el número de WhatsApp', () => {
    expect(can(owner, 'whatsapp.connect')).toBe(true)
    expect(can(admin, 'whatsapp.connect')).toBe(false)
    expect(can(seller, 'whatsapp.connect')).toBe(false)
    expect(can(systemCtx('worker:reminders'), 'whatsapp.connect')).toBe(false)
    expect(() => authorize(admin, 'whatsapp.connect')).toThrow(ForbiddenError)
    expect(() => authorize(owner, 'whatsapp.connect')).not.toThrow()
  })
  it('la caja la ven el propietario y el administrador, no el vendedor', () => {
    expect(can(owner, 'cash.read')).toBe(true)
    expect(can(admin, 'cash.read')).toBe(true)
    expect(can(seller, 'cash.read')).toBe(false)
  })
  it('V6a: solo P y A revisan abonos; V y el sistema no', () => {
    expect(can(owner, 'payment.review')).toBe(true)
    expect(can(admin, 'payment.review')).toBe(true)
    expect(can(seller, 'payment.review')).toBe(false)
    expect(can(systemCtx('worker:holds.expire'), 'payment.review')).toBe(false)
    expect(() => authorize(admin, 'payment.review', 'v2')).toThrow(ForbiddenError)
    expect(() => authorize(admin, 'payment.review', 'v1')).not.toThrow()
  })
  it('D-38: solo P y A devuelven, retienen o anulan una garantía', () => {
    expect(can(owner, 'guarantee.manage')).toBe(true)
    expect(can(admin, 'guarantee.manage')).toBe(true)
    expect(can(seller, 'guarantee.manage')).toBe(false)
  })
  it('alcance define salones', () => {
    expect(inScope(owner, 'v9')).toBe(true)
    expect(inScope(admin, 'v1')).toBe(true)
    expect(inScope(admin, 'v2')).toBe(false)
    expect(inScope(admin, null)).toBe(false)
    expect(inScope(owner, null)).toBe(true) // null = ámbito global (gastos generales)
  })
  it('authorize lanza Forbidden', () => {
    expect(() => authorize(admin, 'venue.block', 'v2')).toThrow(ForbiddenError)
    expect(() => authorize(seller, 'venue.block', 'v1')).toThrow(ForbiddenError)
    expect(() => authorize(admin, 'venue.block', 'v1')).not.toThrow()
  })
  it('scopeFilter', () => {
    expect(scopeFilter(owner)).toEqual({})
    expect(scopeFilter(admin)).toEqual({ venueId: { in: ['v1'] } })
  })
  it('actor de sistema solo acciones enumeradas', () => {
    const sys = systemCtx('worker:holds.expire')
    expect(can(sys, 'system.expireHold')).toBe(true)
    expect(can(sys, 'payment.register')).toBe(false)
    expect(inScope(sys, 'v7')).toBe(true)
  })
})
