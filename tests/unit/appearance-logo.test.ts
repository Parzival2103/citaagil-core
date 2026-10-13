import { describe, expect, it } from 'vitest'
import { ValidationError } from '@/lib/errors'
import { assertLogo } from '@/modules/appearance/logo'

describe('assertLogo', () => {
  it('rechaza un tipo que no es imagen', () => {
    expect(() => assertLogo({ type: 'text/plain', size: 10 })).toThrow(ValidationError)
  })
  it('rechaza más de 1 MB', () => {
    expect(() => assertLogo({ type: 'image/png', size: 1_000_001 })).toThrow(ValidationError)
  })
  it('acepta png pequeño', () => {
    expect(assertLogo({ type: 'image/png', size: 100 })).toBe('png')
  })
})
