import { describe, expect, it } from 'vitest'
import { decodePreview, encodePreview, paintStyle } from '@/lib/theme/preview'

describe('paintStyle', () => {
  it('sin preview pinta el color guardado', () => {
    const css = paintStyle({ primaryColor: '#0B5FFF', menuScheme: 'LIGHT' }, null)
    expect(css).toContain('--primary:#0B5FFF')
  })
  it('la preview pinta otro color y no hace falta la base', () => {
    const raw = encodePreview({ primaryColor: '#FFFF00', menuScheme: 'LIGHT' })
    const css = paintStyle({ primaryColor: '#0B5FFF', menuScheme: 'LIGHT' }, decodePreview(raw))
    expect(css).toContain('--primary:#FFFF00')
    expect(css).toContain('--primary-foreground:#14181E')
  })
  it('una cookie rota se ignora', () => {
    expect(decodePreview('no-es-json')).toBeNull()
    const css = paintStyle({ primaryColor: '#1F4D3A', menuScheme: 'LIGHT' }, decodePreview('{'))
    expect(css).toContain('--primary:#1F4D3A')
  })
  it('un hex o esquema inválido no es preview', () => {
    expect(decodePreview(JSON.stringify({ primaryColor: 'verde', menuScheme: 'LIGHT' }))).toBeNull()
    expect(
      decodePreview(JSON.stringify({ primaryColor: '#0B5FFF', menuScheme: 'BLUE' })),
    ).toBeNull()
    expect(decodePreview(undefined)).toBeNull()
  })
  it('si el preview no se puede pintar, usa el par guardado', () => {
    const raw = encodePreview({ primaryColor: '#F5F5F5', menuScheme: 'LIGHT' })
    const css = paintStyle({ primaryColor: '#0B5FFF', menuScheme: 'LIGHT' }, decodePreview(raw))
    expect(css).toContain('--primary:#0B5FFF')
  })
  it('si el guardado tampoco se puede pintar, usa el sello por defecto', () => {
    const raw = encodePreview({ primaryColor: '#F5F5F5', menuScheme: 'LIGHT' })
    const css = paintStyle({ primaryColor: '#F5F5F5', menuScheme: 'LIGHT' }, decodePreview(raw))
    expect(css).toContain('--primary:#1F4D3A')
    expect(css).toContain('--background:#EEF1F4')
  })
})
