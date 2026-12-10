import { describe, expect, it } from 'vitest'
import { formatMxPhone, normalizeMxPhone, tryNormalizeMxPhone } from '@citaagil/platform/phone-mx'

describe('phone-mx', () => {
  it('normaliza a 10 dígitos', () => {
    expect(normalizeMxPhone('5512345678')).toBe('5512345678')
    expect(normalizeMxPhone('+52 55 1234 5678')).toBe('5512345678')
  })
  it('formatea para mostrar', () => {
    expect(formatMxPhone('5512345678')).toBe('(551) 234-5678')
  })
  it('tryNormalize no lanza', () => {
    expect(tryNormalizeMxPhone('no')).toBeNull()
  })
})
