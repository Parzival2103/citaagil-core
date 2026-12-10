import { describe, expect, it } from 'vitest'
import { sanitizeMoneyInput } from '@citaagil/platform/money-input'

describe('sanitizeMoneyInput', () => {
  it('quita letras y el tercer decimal', () => {
    expect(sanitizeMoneyInput('12a3.456')).toBe('123.45')
    expect(sanitizeMoneyInput('10.2.3')).toBe('10.23')
  })
  it('conserva un decimal incompleto', () => {
    expect(sanitizeMoneyInput('10.')).toBe('10.')
  })
})
