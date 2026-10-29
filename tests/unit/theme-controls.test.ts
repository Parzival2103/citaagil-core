import { describe, expect, it } from 'vitest'
import { PRODUCT_DARK, PRODUCT_LIGHT } from '@/lib/theme/tokens'
import { contrastRatio } from '@/lib/theme/contrast'
import { themeStyle } from '@/lib/theme/apply'

describe('bordes de control', () => {
  it.each([
    ['claro', PRODUCT_LIGHT],
    ['oscuro', PRODUCT_DARK],
  ])('%s: el borde de control llega a 3:1 contra la tarjeta y la página', (_name, p) => {
    expect(contrastRatio(p.borderControl, p.card)).toBeGreaterThanOrEqual(3)
    expect(contrastRatio(p.borderControl, p.background)).toBeGreaterThanOrEqual(3)
  })

  it('el tema emite el borde de control', () => {
    const light = themeStyle({ scheme: 'LIGHT', primary: '#1F4D3A' })
    expect(light['--border-control']).toBe(PRODUCT_LIGHT.borderControl)
    expect(light['--lilac']).toBe(PRODUCT_LIGHT.lilac)
    const dark = themeStyle({ scheme: 'DARK', primary: '#1F4D3A' })
    expect(dark['--border-control']).toBe(PRODUCT_DARK.borderControl)
  })
})
