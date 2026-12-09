import { describe, expect, it } from 'vitest'
import { assertAdjustable, releaseState, splitBalance } from '@/modules/commissions/domain/release'

const TZ = 'America/Tijuana'
/** 7 dic 2026, 12:00 en Tijuana. */
const NOW = new Date('2026-12-07T20:00:00.000Z')

const event = (status: string, eventDate: string) =>
  ({ status, eventDate, timeZone: TZ }) as Parameters<typeof releaseState>[0]

describe('releaseState (D-36)', () => {
  it('un confirmado se libera el día del evento', () => {
    expect(releaseState(event('CONFIRMED', '2026-12-07'), NOW)).toBe('RELEASED')
  })

  it('un confirmado de mañana sigue por liberar', () => {
    expect(releaseState(event('CONFIRMED', '2026-12-08'), NOW)).toBe('PENDING')
  })

  it('el día se mide en la zona del evento, no en UTC', () => {
    // 8 dic 03:00 UTC todavía es 7 dic en Tijuana.
    const late = new Date('2026-12-08T03:00:00.000Z')
    expect(releaseState(event('CONFIRMED', '2026-12-08'), late)).toBe('PENDING')
  })

  it('un realizado está liberado', () => {
    expect(releaseState(event('COMPLETED', '2026-11-01'), NOW)).toBe('RELEASED')
  })

  it('un apartado con fecha pasada no se libera hasta confirmarlo', () => {
    expect(releaseState(event('HOLD', '2026-11-01'), NOW)).toBe('PENDING')
  })

  it('un cancelado no se libera nunca', () => {
    expect(releaseState(event('CANCELLED', '2026-11-01'), NOW)).toBe('CANCELLED')
  })
})

describe('splitBalance (D-36)', () => {
  it('separa lo disponible de lo que falta por liberar y omite cancelados', () => {
    expect(
      splitBalance(
        [
          { amount: 10_000n, event: event('COMPLETED', '2026-11-01') },
          { amount: 7_000n, event: event('CONFIRMED', '2027-01-15') },
          { amount: 9_999n, event: event('CANCELLED', '2026-11-01') },
          { amount: -4_000n, event: null },
        ],
        NOW,
      ),
    ).toEqual({ available: 6_000n, pending: 7_000n })
  })

  it('lo pagado de un evento que luego se canceló deja el disponible en negativo', () => {
    expect(
      splitBalance(
        [
          { amount: 5_000n, event: event('CANCELLED', '2026-12-20') },
          { amount: -5_000n, event: null },
        ],
        NOW,
      ),
    ).toEqual({ available: -5_000n, pending: 0n })
  })
})

describe('assertAdjustable (D-36)', () => {
  it('un cancelado no admite sumar comisión', () => {
    expect(() => assertAdjustable('CANCELLED', 1n)).toThrow(/cancelado/)
  })

  it('un cancelado sí admite restar', () => {
    expect(() => assertAdjustable('CANCELLED', -1n)).not.toThrow()
  })

  it('los demás estados admiten sumar', () => {
    expect(() => assertAdjustable('CONFIRMED', 1n)).not.toThrow()
    expect(() => assertAdjustable('EXPIRED', 1n)).not.toThrow()
  })
})
