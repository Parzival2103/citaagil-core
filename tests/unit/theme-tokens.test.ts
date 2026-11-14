import { describe, expect, it } from 'vitest'
import { DEFAULT_PRIMARY, themeStyle, themeStyleToString } from '@/lib/theme/apply'

describe('themeStyle', () => {
  it('el sello por defecto pinta --primary en claro', () => {
    const css = themeStyleToString(themeStyle({ scheme: 'LIGHT', primary: DEFAULT_PRIMARY }))
    expect(css).toContain(`--primary:${DEFAULT_PRIMARY}`)
    expect(css).toContain('--primary-foreground:#FFFFFF')
    expect(css).toContain('--background:#EEF1F4')
  })
  it('las marcas del calendario usan rojo y amarillo vivos, distintos del texto de estado', () => {
    const light = themeStyle({ scheme: 'LIGHT', primary: DEFAULT_PRIMARY })
    expect(light['--mark-danger']).toBe('#DC2626')
    expect(light['--mark-warning']).toBe('#EAB308')
    expect(light['--mark-danger']).not.toBe(light['--danger'])
    expect(light['--mark-warning']).not.toBe(light['--warning'])
    const dark = themeStyle({ scheme: 'DARK', primary: DEFAULT_PRIMARY })
    expect(dark['--mark-danger']).toBe('#F87171')
    expect(dark['--mark-warning']).toBe('#FACC15')
  })
  it('en oscuro --primary no es el hex crudo', () => {
    const css = themeStyleToString(themeStyle({ scheme: 'DARK', primary: DEFAULT_PRIMARY }))
    expect(css).not.toContain(`--primary:${DEFAULT_PRIMARY}`)
    expect(css).toContain('--background:#14181E')
  })
})
