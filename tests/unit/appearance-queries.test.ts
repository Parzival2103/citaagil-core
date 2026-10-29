import { describe, expect, it } from 'vitest'
import { appearanceQueries } from '@/modules/appearance/queries'

describe('consultas de apariencia', () => {
  it('no ofrece un lector de módulos', () => {
    expect(appearanceQueries).not.toHaveProperty('getModules')
  })
})
