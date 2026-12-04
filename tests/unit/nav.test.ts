import { describe, expect, it } from 'vitest'
import { activeNav, navItems, showsVenueSelect, venueHref } from '@/components/shell/nav'

describe('navegación', () => {
  it('Inicio, Calendario, Clientes, Cobros y Más en el orden de §7.2; Cobros apagado salvo para quien revisa abonos', () => {
    const off = navItems()
    expect(off.map((i) => i.id)).toEqual(['inicio', 'calendario', 'clientes', 'cobros', 'mas'])
    expect(off.filter((i) => i.enabled).map((i) => i.id)).toEqual([
      'inicio',
      'calendario',
      'clientes',
      'mas',
    ])
    expect(off.find((i) => i.id === 'cobros')).toMatchObject({ enabled: false, label: 'Cobros' })
    expect(navItems({ cobros: false }).find((i) => i.id === 'cobros')?.enabled).toBe(false)
    const on = navItems({ cobros: true })
    expect(on.filter((i) => i.enabled).map((i) => i.id)).toEqual([
      'inicio',
      'calendario',
      'clientes',
      'cobros',
      'mas',
    ])
    expect(on.find((i) => i.id === 'cobros')).toMatchObject({ enabled: true, href: '/cobros' })
    expect(navItems({ includeCobros: false }).map((i) => i.id)).toEqual([
      'inicio',
      'calendario',
      'clientes',
      'mas',
    ])
  })

  it('el vendedor no ve Cobros ni Más: Citas y Comisiones ocupan esos puestos', () => {
    expect(
      navItems({
        direct: [
          { id: 'citas', href: '/citas', label: 'Citas' },
          { id: 'comisiones', href: '/comisiones', label: 'Comisiones' },
        ],
      }).map((i) => i.id),
    ).toEqual(['inicio', 'calendario', 'clientes', 'citas', 'comisiones'])
    expect(navItems({ direct: [] }).map((i) => i.id)).toEqual(['inicio', 'calendario', 'clientes'])
    expect(activeNav('/citas/abc', ['citas', 'comisiones'])).toBe('citas')
    expect(activeNav('/comisiones', ['citas', 'comisiones'])).toBe('comisiones')
  })

  it('marca la sección por ruta', () => {
    expect(activeNav('/inicio')).toBe('inicio')
    expect(activeNav('/eventos/abc')).toBe('calendario')
    expect(activeNav('/clientes/abc')).toBe('clientes')
    expect(activeNav('/cobros')).toBe('cobros')
    expect(activeNav('/citas/abc')).toBe('mas')
    expect(activeNav('/mensajes')).toBe('mas')
    expect(activeNav('/configuracion/empresa')).toBe('mas')
    expect(activeNav('/perfil')).toBe('mas')
  })

  it('el selector de salón solo vive en rutas exactas que filtran por salón (M-6)', () => {
    expect(showsVenueSelect('/inicio')).toBe(true)
    expect(showsVenueSelect('/calendario')).toBe(true)
    expect(showsVenueSelect('/citas')).toBe(true)
    expect(showsVenueSelect('/cobros')).toBe(true)
    expect(showsVenueSelect('/citas/nueva')).toBe(false)
    expect(showsVenueSelect('/citas/abc')).toBe(false)
    expect(showsVenueSelect('/clientes')).toBe(false)
    expect(showsVenueSelect('/mensajes')).toBe(false)
    expect(showsVenueSelect('/eventos/abc')).toBe(false)
    expect(showsVenueSelect('/configuracion/empresa')).toBe(false)
  })

  it('al cambiar de salón conserva todo salvo el salón anterior', () => {
    expect(venueHref('/citas', 'vista=dia&fecha=2026-11-02&vendedor=u1&salon=a', 'b')).toBe(
      '/citas?vista=dia&fecha=2026-11-02&vendedor=u1&salon=b',
    )
    expect(venueHref('/citas', 'vista=dia&salon=a', 'todos')).toBe('/citas?vista=dia')
    expect(venueHref('/calendario', '', 'todos')).toBe('/calendario')
  })
})
