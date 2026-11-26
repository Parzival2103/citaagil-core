import { describe, expect, it } from 'vitest'
import { buildHomeKpis, resolveVenue } from '@/app/(app)/(v0)/inicio/home-kpis'

describe('tarjetas de Inicio', () => {
  it('un cero es un dato: la tarjeta se pinta con 0', () => {
    expect(buildHomeKpis({ monthEvents: 0, monthHref: '/calendario' })).toEqual([
      expect.objectContaining({ id: 'eventos-mes', value: '0' }),
    ])
  })

  it('solo pinta métricas con fuente (sin Cobros ni Pendiente hasta V6)', () => {
    const kpis = buildHomeKpis({ monthEvents: 4, monthHref: '/calendario?mes=2026-10-01' })
    expect(kpis.map((k) => k.id)).toEqual(['eventos-mes'])
    expect(kpis[0]).toMatchObject({ value: '4', href: '/calendario?mes=2026-10-01' })
    expect(kpis[0]?.label).toMatch(/eventos del mes/i)
  })

  it('la tarjeta no lleva la explicación de los estados', () => {
    const kpis = buildHomeKpis({ monthEvents: 4, monthHref: '/calendario' })
    expect(kpis[0]).not.toHaveProperty('hint')
    expect(JSON.stringify(kpis[0])).not.toMatch(/borradores|cotizados|apartados/i)
  })

  it('suma las cifras solo cuando se le pasan', () => {
    const only = buildHomeKpis({ monthEvents: 2, monthHref: '/calendario' })
    expect(only.map((k) => k.id)).toEqual(['eventos-mes'])
    const full = buildHomeKpis({
      monthEvents: 2,
      monthHref: '/calendario',
      collectedLabel: '$2,000.00',
      netLabel: '$1,500.00',
    })
    expect(full.map((k) => k.label)).toContain('Cobrado de eventos del mes')
    expect(full.map((k) => k.label)).toContain('Resultado del mes')
    expect(full.map((k) => k.label)).not.toContain('Cobros del mes')
    expect(full.map((k) => k.label)).not.toContain('Flujo neto del mes')
  })

  it('con pendiente a 7 y 30 días agrega la tarjeta; sin él, no', () => {
    const withPending = buildHomeKpis({
      monthEvents: 2,
      monthHref: '/calendario',
      pending: { seven: '$1.00', thirty: '$2.00' },
    })
    const card = withPending.find((k) => k.id === 'pendiente-7-30')
    expect(card).toMatchObject({
      label: 'Pendiente a 30 días',
      href: '/reportes',
      value: '$2.00',
    })
    expect(card).not.toHaveProperty('note')
    expect(card).not.toHaveProperty('figures')
    expect(JSON.stringify(card)).not.toContain('$1.00')
    const without = buildHomeKpis({ monthEvents: 4, monthHref: '/calendario?mes=2026-10-01' })
    expect(without.map((k) => k.id)).toEqual(['eventos-mes'])
  })

  it('en cero la tarjeta de pendiente a 7 y 30 días se incluye', () => {
    const kpis = buildHomeKpis({
      monthEvents: 0,
      monthHref: '/calendario',
      pending: { seven: '$0.00', thirty: '$0.00' },
    })
    expect(kpis.find((k) => k.id === 'pendiente-7-30')).toMatchObject({
      value: '$0.00',
    })
    expect(kpis.find((k) => k.id === 'pendiente-7-30')).not.toHaveProperty('note')
  })
})

describe('alcance de Inicio (CA-1)', () => {
  const venues = [{ id: 'a' }, { id: 'b' }]
  it('acepta un salón del alcance', () => {
    expect(resolveVenue('a', venues)).toBe('a')
  })
  it('ignora un salón fuera del alcance o ausente', () => {
    expect(resolveVenue('x', venues)).toBe('todos')
    expect(resolveVenue(undefined, venues)).toBe('todos')
  })
})
