import { describe, expect, it } from 'vitest'
import { DEFAULT_PRIMARY, themeStyle, themeStyleToString } from '@/lib/theme/apply'

describe('themeStyle', () => {
  it('el sello por defecto pinta --primary en claro', () => {
    const css = themeStyleToString(themeStyle({ scheme: 'LIGHT', primary: DEFAULT_PRIMARY }))
    expect(css).toContain(`--primary:${DEFAULT_PRIMARY}`)
    expect(css).toContain('--primary-foreground:#FFFFFF')
    expect(css).toContain('--background:#EEF1F4')
  })
  it('en oscuro --primary no es el hex crudo', () => {
    const css = themeStyleToString(themeStyle({ scheme: 'DARK', primary: DEFAULT_PRIMARY }))
    expect(css).not.toContain(`--primary:${DEFAULT_PRIMARY}`)
    expect(css).toContain('--background:#14181E')
  })
})
