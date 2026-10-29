import { describe, expect, it } from 'vitest'
import { CONFIG_ITEMS, configItems } from '@/app/(app)/(v0)/configuracion/config-items'

describe('CONFIG_ITEMS', () => {
  it('orden y enlaces de las secciones de configuración', () => {
    expect(CONFIG_ITEMS.map((i) => i.label)).toEqual([
      'Empresa',
      'Apariencia',
      'Políticas',
      'Salones',
      'Catálogo',
      'Equipo',
      'Plantillas de WhatsApp',
    ])
    const politicas = CONFIG_ITEMS.find((i) => i.label === 'Políticas')
    expect(politicas?.href).toBe('/configuracion/politicas')
    expect(politicas?.hint).toBe('Horas de apartado, anticipo, liquidación y descuento')
  })

  it('Starter no anuncia documentos ni las políticas de venta', () => {
    const items = configItems('starter')
    expect(items.find((i) => i.label === 'Empresa')?.hint).toBe('Datos del negocio')
    expect(items.find((i) => i.label === 'Políticas')?.hint).toBe('Horas de apartado')
    expect(items.map((i) => i.label)).not.toContain('Catálogo')
  })
})
