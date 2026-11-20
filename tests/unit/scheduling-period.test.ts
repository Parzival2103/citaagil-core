import { describe, expect, it } from 'vitest'
import {
  localDatesCovered,
  periodFor,
  SHIFTS_UNSUPPORTED,
  slotTimesFor,
} from '@/modules/scheduling/period'

const TZ = 'America/Tijuana'
const noTimes = { startLocal: null, endLocal: null, endsNextDay: false }

function errorOf(fn: () => unknown): unknown {
  try {
    fn()
  } catch (e) {
    return e
  }
  throw new Error('se esperaba un error')
}

describe('periodFor (adaptador a computePeriod de V0)', () => {
  it('FULL_DAY: día local exacto; los buffers del salón se ignoran (CAL-RN-09)', () => {
    const plain = periodFor(
      { occupancyMode: 'FULL_DAY', bufferBeforeMin: 0, bufferAfterMin: 0 },
      { date: '2026-11-14', ...noTimes, timeZone: TZ },
    )
    expect(plain.start.toISOString()).toBe('2026-11-14T08:00:00.000Z')
    expect(plain.end.toISOString()).toBe('2026-11-15T08:00:00.000Z')
    const buffered = periodFor(
      { occupancyMode: 'FULL_DAY', bufferBeforeMin: 60, bufferAfterMin: 30 },
      { date: '2026-11-14', ...noTimes, timeZone: TZ },
    )
    expect(buffered).toEqual(plain)
  })

  it('TIME_RANGE: los buffers del salón sí se suman', () => {
    const p = periodFor(
      { occupancyMode: 'TIME_RANGE', bufferBeforeMin: 60, bufferAfterMin: 30 },
      {
        date: '2026-11-14',
        startLocal: '10:00',
        endLocal: '12:00',
        endsNextDay: false,
        timeZone: TZ,
      },
    )
    expect(p.start.toISOString()).toBe('2026-11-14T17:00:00.000Z')
    expect(p.end.toISOString()).toBe('2026-11-14T20:30:00.000Z')
  })

  it('TIME_RANGE: usa hora de inicio, hora de fin y cruce de medianoche', () => {
    const p = periodFor(
      { occupancyMode: 'TIME_RANGE', bufferBeforeMin: 0, bufferAfterMin: 0 },
      {
        date: '2026-11-14',
        startLocal: '20:00',
        endLocal: '02:00',
        endsNextDay: true,
        timeZone: TZ,
      },
    )
    expect(p.start.toISOString()).toBe('2026-11-15T04:00:00.000Z')
    expect(p.end.toISOString()).toBe('2026-11-15T10:00:00.000Z')
  })

  it('TIME_RANGE sin horas → ValidationError en startLocal', () => {
    expect(
      errorOf(() =>
        periodFor(
          { occupancyMode: 'TIME_RANGE', bufferBeforeMin: 0, bufferAfterMin: 0 },
          { date: '2026-11-14', ...noTimes, timeZone: TZ },
        ),
      ),
    ).toMatchObject({ code: 'VALIDATION', field: 'startLocal' })
  })

  it('SHIFTS no se admite en V2 y el mensaje no dice "turno"', () => {
    expect(
      errorOf(() =>
        periodFor(
          { occupancyMode: 'SHIFTS', bufferBeforeMin: 0, bufferAfterMin: 0 },
          { date: '2026-11-14', ...noTimes, timeZone: TZ },
        ),
      ),
    ).toMatchObject({ code: 'VALIDATION', message: SHIFTS_UNSUPPORTED })
    expect(SHIFTS_UNSUPPORTED).not.toMatch(/turno/i)
  })
})

describe('slotTimesFor', () => {
  it('en FULL_DAY descarta las horas recibidas', () => {
    expect(
      slotTimesFor('FULL_DAY', { startLocal: '10:00', endLocal: '12:00', endsNextDay: true }),
    ).toEqual(noTimes)
  })
  it('en TIME_RANGE conserva las horas', () => {
    expect(slotTimesFor('TIME_RANGE', { startLocal: '10:00', endLocal: '12:00' })).toEqual({
      startLocal: '10:00',
      endLocal: '12:00',
      endsNextDay: false,
    })
  })
})

describe('localDatesCovered', () => {
  it('un día completo toca una sola fecha local', () => {
    expect(
      localDatesCovered(
        { start: new Date('2026-11-14T08:00:00Z'), end: new Date('2026-11-15T08:00:00Z') },
        TZ,
      ),
    ).toEqual(['2026-11-14'])
  })
  it('un horario que cruza medianoche toca dos fechas', () => {
    expect(
      localDatesCovered(
        { start: new Date('2026-11-15T04:00:00Z'), end: new Date('2026-11-15T10:00:00Z') },
        TZ,
      ),
    ).toEqual(['2026-11-14', '2026-11-15'])
  })
})
