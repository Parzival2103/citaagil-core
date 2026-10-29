import { describe, expect, it } from 'vitest'
import { prototypeMasItems } from '@/app/(prototipo)/prototipo/despues/mas-items'

describe('lista Más del prototipo', () => {
  it('muestra Mensajes solo si el plan incluye avisos de WhatsApp', () => {
    expect(prototypeMasItems('max')).toContain('Mensajes')
    expect(prototypeMasItems('plus')).not.toContain('Mensajes')
    expect(prototypeMasItems('starter')).not.toContain('Mensajes')
  })

  it('conserva Citas, Reportes, Configuración y Perfil en cualquier plan', () => {
    expect(prototypeMasItems('starter')).toEqual(['Citas', 'Reportes', 'Configuración', 'Perfil'])
    expect(prototypeMasItems('max')).toEqual([
      'Citas',
      'Reportes',
      'Mensajes',
      'Configuración',
      'Perfil',
    ])
  })
})
