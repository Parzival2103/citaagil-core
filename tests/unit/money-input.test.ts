import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MoneyField } from '@/components/money-field'
import { parseMoney } from '@/lib/money'
import { sanitizeMoneyInput } from '@/lib/money-input'

describe('importe al escribir', () => {
  it('quita letras y el tercer decimal', () => {
    expect(sanitizeMoneyInput('12a3.456')).toBe('123.45')
    expect(sanitizeMoneyInput('10.2.3')).toBe('10.23')
  })

  it('conserva un decimal incompleto', () => {
    expect(sanitizeMoneyInput('10.')).toBe('10.')
    expect(sanitizeMoneyInput('10.5')).toBe('10.5')
  })

  it('deja pasar vacío, un punto inicial y los ceros a la izquierda', () => {
    expect(sanitizeMoneyInput('')).toBe('')
    expect(sanitizeMoneyInput('.5')).toBe('.5')
    expect(sanitizeMoneyInput('007')).toBe('007')
  })

  it('limpia un importe pegado con símbolo y separadores de miles', () => {
    expect(sanitizeMoneyInput('$1,234.567')).toBe('1,234.56')
  })

  it('no borra la coma: «1500,50» se queda para que parseMoney lo rechace', () => {
    expect(sanitizeMoneyInput('1500,50')).toBe('1500,50')
    expect(sanitizeMoneyInput('10.2,3')).toBe('10.23')
    expect(() => parseMoney(sanitizeMoneyInput('1500,50'))).toThrow()
    expect(parseMoney(sanitizeMoneyInput('$1,234.567'))).toBe(123456n)
  })

  it('quita el signo menos, salvo que el campo admita ajustes en contra', () => {
    expect(sanitizeMoneyInput('-50.00')).toBe('50.00')
    expect(sanitizeMoneyInput('5-0')).toBe('50')
    expect(sanitizeMoneyInput('-50.001', { allowNegative: true })).toBe('-50.00')
    expect(sanitizeMoneyInput('5-0', { allowNegative: true })).toBe('50')
  })
})

describe('MoneyField', () => {
  it('es un input de texto con teclado decimal y sin autocompletado', () => {
    const html = renderToStaticMarkup(
      createElement(MoneyField, { name: 'amount', id: 'x', defaultValue: '10.50', required: true }),
    )
    expect(html).toContain('type="text"')
    expect(html).toContain('inputMode="decimal"')
    expect(html).toContain('autoComplete="off"')
    expect(html).toContain('name="amount"')
    expect(html).toContain('id="x"')
    expect(html).toContain('value="10.50"')
    expect(html).toContain('min-h-11')
  })

  it('controlado muestra el texto recibido', () => {
    const html = renderToStaticMarkup(
      createElement(MoneyField, { value: '12.3', onValueChange: () => {} }),
    )
    expect(html).toContain('value="12.3"')
  })
})
