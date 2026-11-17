import { describe, expect, it } from 'vitest'
import { CONFIG_ITEMS, configItems } from '@/app/(app)/(v0)/configuracion/config-items'
import { areaOn } from '@/lib/plan'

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
      'WhatsApp',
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

  it('la conexión de WhatsApp solo aparece donde el plan incluye avisos', () => {
    const whatsapp = configItems('max').find((i) => i.label === 'WhatsApp')
    expect(whatsapp).toEqual({
      href: '/configuracion/whatsapp',
      label: 'WhatsApp',
      hint: 'Número que manda los avisos',
    })
    const labels = configItems('max').map((i) => i.label)
    expect(labels.indexOf('WhatsApp')).toBe(labels.indexOf('Plantillas de WhatsApp') + 1)
    for (const plan of ['starter', 'plus'] as const) {
      expect(areaOn(plan, 'whatsapp')).toBe(false)
      expect(configItems(plan).map((i) => i.href)).not.toContain('/configuracion/whatsapp')
    }
  })
})
