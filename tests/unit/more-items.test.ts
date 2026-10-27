import { describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { moreItems } from '@/components/shell/more-items'

const ctx = (role: 'OWNER' | 'ADMIN' | 'SELLER'): Ctx => ({
  actor: { kind: 'user', id: 'u', role, name: 'U' },
  venueIds: role === 'OWNER' ? 'ALL' : ['v1'],
})
const labels = (c: Ctx, notifications: boolean, commissions = false) =>
  moreItems(c, { notifications, commissions }).map((i) => i.label)

describe('opciones de «Más»', () => {
  it('P: Citas, Mensajes y Configuración', () => {
    expect(labels(ctx('OWNER'), true)).toEqual([
      'Citas',
      'Reportes',
      'Mensajes',
      'Configuración',
      'Perfil',
    ])
  })
  it('A: Citas y Mensajes; sin Configuración', () => {
    expect(labels(ctx('ADMIN'), true)).toEqual(['Citas', 'Reportes', 'Mensajes', 'Perfil'])
  })
  it('V: solo Citas', () => {
    expect(labels(ctx('SELLER'), true)).toEqual(['Citas', 'Perfil'])
  })
  it('con Notificaciones apagado no hay Mensajes (D-24)', () => {
    expect(labels(ctx('OWNER'), false)).toEqual(['Citas', 'Reportes', 'Configuración', 'Perfil'])
    expect(labels(ctx('ADMIN'), false)).toEqual(['Citas', 'Reportes', 'Perfil'])
  })
  it('con Comisiones encendido, P/A/V ven el enlace', () => {
    expect(labels(ctx('OWNER'), true, true)).toEqual([
      'Citas',
      'Reportes',
      'Mensajes',
      'Comisiones',
      'Configuración',
      'Perfil',
    ])
    expect(labels(ctx('ADMIN'), true, true)).toEqual([
      'Citas',
      'Reportes',
      'Mensajes',
      'Comisiones',
      'Perfil',
    ])
    expect(labels(ctx('SELLER'), true, true)).toEqual(['Citas', 'Comisiones', 'Perfil'])
  })
  it('con Comisiones apagado no hay enlace', () => {
    expect(labels(ctx('OWNER'), true, false)).not.toContain('Comisiones')
  })
})
