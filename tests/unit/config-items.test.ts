import { describe, expect, it } from 'vitest'
import { CONFIG_ITEMS } from '@/app/(app)/(v0)/configuracion/config-items'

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
  })
})
