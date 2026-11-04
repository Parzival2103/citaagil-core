import { describe, expect, it } from 'vitest'
import { appointmentEnd, findOverlap } from '@/modules/appointments/domain/overlap'

const at = (iso: string) => new Date(iso)

describe('solapamiento por vendedor (D-07)', () => {
  const base = { id: 'a', startsAt: at('2030-01-10T18:00:00Z'), durationMin: 60 }

  it('el fin es inicio + duración', () => {
    expect(appointmentEnd(base).toISOString()).toBe('2030-01-10T19:00:00.000Z')
  })

  it('choca si se enciman; adyacentes no chocan', () => {
    expect(findOverlap({ startsAt: at('2030-01-10T18:30:00Z'), durationMin: 60 }, [base])).toBe(
      base,
    )
    expect(findOverlap({ startsAt: at('2030-01-10T17:30:00Z'), durationMin: 31 }, [base])).toBe(
      base,
    )
    expect(
      findOverlap({ startsAt: at('2030-01-10T19:00:00Z'), durationMin: 30 }, [base]),
    ).toBeNull()
    expect(
      findOverlap({ startsAt: at('2030-01-10T17:00:00Z'), durationMin: 60 }, [base]),
    ).toBeNull()
  })

  it('no choca consigo misma al reprogramar', () => {
    expect(
      findOverlap({ id: 'a', startsAt: at('2030-01-10T18:15:00Z'), durationMin: 60 }, [base]),
    ).toBeNull()
  })
})
