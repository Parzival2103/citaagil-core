import { describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import { moreItems } from '@/components/shell/more-items'
import { sideGroups, sideLinkActive } from '@/components/shell/side-nav-model'

const ctx = (role: 'OWNER' | 'ADMIN' | 'SELLER'): Ctx => ({
  actor: { kind: 'user', id: 'u', role, name: 'U' },
  venueIds: role === 'OWNER' ? 'ALL' : ['v1'],
})

const labels = (role: 'OWNER' | 'ADMIN' | 'SELLER', notifications: boolean, commissions = false) =>
  sideGroups({
    more: moreItems(ctx(role), { notifications, commissions }),
    cobros: role !== 'SELLER',
  }).map((group) => ({ id: group.id, links: group.links.map((link) => link.label) }))

describe('barra lateral', () => {
  it('el propietario ve operación, administración y sistema, sin menú Más', () => {
    expect(labels('OWNER', true, true)).toEqual([
      {
        id: 'operacion',
        links: ['Inicio', 'Calendario', 'Citas', 'Clientes', 'Cobros'],
      },
      { id: 'seguimiento', links: ['Reportes', 'Mensajes', 'Comisiones'] },
      { id: 'sistema', links: ['Configuración'] },
    ])
  })

  it('el administrador no ve Configuración', () => {
    const groups = labels('ADMIN', true, true)
    expect(groups.map((group) => group.id)).toEqual(['operacion', 'seguimiento'])
    expect(groups[1]?.links).toEqual(['Reportes', 'Mensajes', 'Comisiones'])
  })

  it('el vendedor no ve cobros, reportes, mensajes ni configuración', () => {
    expect(labels('SELLER', true, true)).toEqual([
      { id: 'operacion', links: ['Inicio', 'Calendario', 'Citas', 'Clientes'] },
      { id: 'seguimiento', links: ['Comisiones'] },
    ])
    expect(labels('SELLER', true, false)).toEqual([
      { id: 'operacion', links: ['Inicio', 'Calendario', 'Citas', 'Clientes'] },
    ])
  })

  it('sin notificaciones no hay Mensajes', () => {
    const groups = labels('OWNER', false, true)
    expect(groups.find((group) => group.id === 'seguimiento')?.links).toEqual([
      'Reportes',
      'Comisiones',
    ])
  })

  it('marca la sección por ruta, incluido un evento y una subpágina de configuración', () => {
    expect(sideLinkActive('/inicio', 'inicio', '/inicio')).toBe(true)
    expect(sideLinkActive('/eventos/abc', 'calendario', '/calendario')).toBe(true)
    expect(sideLinkActive('/configuracion/salones', 'configuracion', '/configuracion/empresa')).toBe(
      true,
    )
    expect(sideLinkActive('/citas/nueva', 'citas', '/citas')).toBe(true)
    expect(sideLinkActive('/inicio', 'citas', '/citas')).toBe(false)
  })
})
