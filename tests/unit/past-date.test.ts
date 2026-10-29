import { describe, expect, it } from 'vitest'
import { ValidationError } from '@/lib/errors'
import { assertNotPastDate, isPastLocalDate } from '@/lib/past-date'

const now = new Date('2026-10-28T19:00:00Z') // 12:00 en Tijuana
const tz = 'America/Tijuana'

describe('fecha de registro', () => {
  it('hoy en la zona no es pasado', () => {
    expect(isPastLocalDate('2026-10-28', tz, now)).toBe(false)
    expect(() => assertNotPastDate('2026-10-28', tz, now)).not.toThrow()
  })

  it('ayer se rechaza', () => {
    expect(isPastLocalDate('2026-10-27', tz, now)).toBe(true)
    expect(() => assertNotPastDate('2026-10-27', tz, now)).toThrow(ValidationError)
  })

  it('un día posterior pasa', () => {
    expect(isPastLocalDate('2026-10-29', tz, now)).toBe(false)
  })

  it('usa el día de la zona, no el de UTC', () => {
    const lateUtc = new Date('2026-10-29T03:00:00Z') // 20:00 del 28 en Tijuana
    expect(isPastLocalDate('2026-10-28', tz, lateUtc)).toBe(false)
    expect(isPastLocalDate('2026-10-28', 'UTC', lateUtc)).toBe(true)
  })

  it('el mensaje y el campo son los del contrato', () => {
    try {
      assertNotPastDate('2026-10-27', tz, now)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(ValidationError)
      expect((e as ValidationError).message).toBe('Elige hoy o un día posterior')
      expect((e as ValidationError).field).toBe('date')
    }
  })

  it('una fecha inválida no es "pasado": la rechaza isValidLocalDate', () => {
    expect(isPastLocalDate('2026-13-45', tz, now)).toBe(false)
  })
})
