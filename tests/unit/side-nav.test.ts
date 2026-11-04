import { describe, expect, it } from 'vitest'
import type { Ctx } from '@/lib/authz'
import type { PlanName } from '@/lib/plan'
import { moreItems } from '@/components/shell/more-items'
import { sideGroups, sideLinkActive } from '@/components/shell/side-nav-model'

const ctx = (role: 'OWNER' | 'ADMIN' | 'SELLER'): Ctx => ({
  actor: { kind: 'user', id: 'u', role, name: 'U' },
  venueIds: role === 'OWNER' ? 'ALL' : ['v1'],
})

const labels = (role: 'OWNER' | 'ADMIN' | 'SELLER', plan: PlanName) =>
  sideGroups({
    more: moreItems(ctx(role), plan),
    cobros: role !== 'SELLER',
  }).map((group) => ({ id: group.id, links: group.links.map((link) => link.label) }))

describe('barra lateral', () => {
  it('el propietario de Max ve operación, administración y sistema, sin menú Más', () => {
    expect(labels('OWNER', 'max')).toEqual([
      {
        id: 'operacion',
        links: ['Inicio', 'Calendario', 'Citas', 'Clientes', 'Cobros'],
      },
      { id: 'seguimiento', links: ['Reportes', 'Mensajes', 'Comisiones'] },
      { id: 'sistema', links: ['Configuración'] },
    ])
  })

  it('el administrador de Max no ve Configuración', () => {
    const groups = labels('ADMIN', 'max')
    expect(groups.map((group) => group.id)).toEqual(['operacion', 'seguimiento'])
    expect(groups[1]?.links).toEqual(['Reportes', 'Mensajes', 'Comisiones'])
  })

  it('el vendedor de Max no ve cobros, reportes, mensajes ni configuración', () => {
    expect(labels('SELLER', 'max')).toEqual([
      { id: 'operacion', links: ['Inicio', 'Calendario', 'Citas', 'Clientes'] },
      { id: 'seguimiento', links: ['Comisiones'] },
    ])
  })

  it('Plus no trae reportes, mensajes ni comisiones', () => {
    expect(labels('OWNER', 'plus')).toEqual([
      {
        id: 'operacion',
        links: ['Inicio', 'Calendario', 'Citas', 'Clientes', 'Cobros'],
      },
      { id: 'sistema', links: ['Configuración'] },
    ])
    expect(labels('SELLER', 'plus')).toEqual([
      { id: 'operacion', links: ['Inicio', 'Calendario', 'Citas', 'Clientes'] },
    ])
  })

  it('marca la sección por ruta, incluido un evento y una subpágina de configuración', () => {
    expect(sideLinkActive('/inicio', 'inicio', '/inicio')).toBe(true)
    expect(sideLinkActive('/eventos/abc', 'calendario', '/calendario')).toBe(true)
    expect(
      sideLinkActive('/configuracion/salones', 'configuracion', '/configuracion/empresa'),
    ).toBe(true)
    expect(sideLinkActive('/citas/nueva', 'citas', '/citas')).toBe(true)
    expect(sideLinkActive('/inicio', 'citas', '/citas')).toBe(false)
  })
})
