import { describe, expect, it } from 'vitest'
import { dayOf, monthNameOf } from '@/lib/calendar-format'
import { instantToLocal, isValidLocalDate } from '@/lib/time'
import {
  E2E_MONTH_GROUPS,
  E2E_SLOTS,
  E2E_TIME_ZONE,
  e2eDate,
  longDayLabel,
  monthStart,
  nextMonthStart,
  resolveE2eToday,
  slotDate,
  todayInE2eZone,
  type SlotName,
} from '../e2e/dates'

const NAMES = Object.keys(E2E_SLOTS) as SlotName[]

// Fechas frontera: hoy real, fin de año, 31 de enero, fin de febrero (común y bisiesto),
// primero de mes y otros días 31.
const TODAYS = [
  '2026-10-29',
  '2026-12-31',
  '2027-01-31',
  '2027-02-28',
  '2028-02-29',
  '2027-03-01',
  '2026-10-31',
  '2027-05-31',
  '2027-08-31',
]

describe.each(TODAYS)('fechas del e2e con hoy = %s', (today) => {
  const dates = NAMES.map((name) => e2eDate(name, today))

  it('son válidas y posteriores a hoy', () => {
    for (const [i, date] of dates.entries()) {
      expect(isValidLocalDate(date), `${NAMES[i]} → ${date}`).toBe(true)
      expect(date > today, `${NAMES[i]} → ${date}`).toBe(true)
    }
  })

  it('cada uso cae en un día distinto', () => {
    expect(new Set(dates).size).toBe(NAMES.length)
  })

  it('los grupos que se miran en el mismo mes siguen juntos', () => {
    for (const [group, names] of Object.entries(E2E_MONTH_GROUPS)) {
      const months = new Set(names.map((n) => e2eDate(n, today).slice(0, 7)))
      expect(months.size, group).toBe(1)
    }
  })

  it('mes, mes siguiente y etiqueta salen de la misma fecha', () => {
    for (const date of dates) {
      expect(monthStart(date)).toBe(`${date.slice(0, 7)}-01`)
      const next = nextMonthStart(date)
      expect(isValidLocalDate(next)).toBe(true)
      expect(next > date).toBe(true)
      expect(next.endsWith('-01')).toBe(true)
      expect(monthStart(next)).toBe(next)
      // Etiqueta de la celda del calendario: `${día} de ${mes}` (src/app/(app)/calendario/page.tsx).
      expect(longDayLabel(date)).toBe(`${dayOf(date)} de ${monthNameOf(date)}`)
    }
  })

  it('el mes lejano nunca contiene hoy ni a otro uso', () => {
    const far = monthStart(e2eDate('mesLejano', today))
    expect(far.slice(0, 7)).not.toBe(today.slice(0, 7))
    const others = NAMES.filter((n) => n !== 'mesLejano').map((n) => e2eDate(n, today).slice(0, 7))
    expect(others).not.toContain(far.slice(0, 7))
  })
})

describe('slotDate', () => {
  it('avanza por meses y cruza el año', () => {
    expect(slotDate({ month: 1, day: 2 }, '2026-12-31')).toBe('2027-01-02')
    expect(slotDate({ month: 2, day: 28 }, '2027-12-15')).toBe('2028-02-28')
    expect(slotDate({ month: 14, day: 5 }, '2026-10-29')).toBe('2027-12-05')
    expect(slotDate({ month: 36, day: 1 }, '2026-10-29')).toBe('2029-10-01')
  })

  it('con hoy = 2026-10-29 conserva las fechas fijas anteriores de días ≤ 28', () => {
    const today = '2026-10-29'
    expect(e2eDate('calendarioApartado', today)).toBe('2026-12-20')
    expect(e2eDate('qcBloqueo', today)).toBe('2026-12-21')
    expect(e2eDate('v2Bloqueo', today)).toBe('2027-01-22')
    expect(e2eDate('v55Pestanas', today)).toBe('2027-02-10')
    expect(e2eDate('v6aRevision', today)).toBe('2027-03-20')
  })

  it('cada borrador del salón único tiene su propio día (L-0004)', () => {
    const today = '2026-10-29'
    expect(NAMES).not.toContain('citaBorrador')
    expect(NAMES).not.toContain('v55Medidas')
    expect(e2eDate('qcOcupada', today)).toBe('2026-12-14')
    expect(e2eDate('qcOcupadaLibre', today)).toBe('2026-12-13')
    expect(e2eDate('qcOcupadaRepetido', today)).toBe('2026-12-12')
    expect(e2eDate('v55Panel', today)).toBe('2027-02-16')
    expect(e2eDate('v55MedidasMovil', today)).toBe('2027-02-12')
    expect(e2eDate('v55MedidasEscritorio', today)).toBe('2027-02-13')
    expect(e2eDate('v5CitaUno', today)).toBe('2027-03-01')
    expect(e2eDate('dcCitaEscritorio', today)).toBe('2027-03-11')
  })

  it('rechaza meses que no son futuros y días que no existen en todo mes', () => {
    expect(() => slotDate({ month: 0, day: 10 }, '2026-10-29')).toThrow()
    expect(() => slotDate({ month: 1, day: 29 }, '2026-10-29')).toThrow()
    expect(() => slotDate({ month: 1, day: 0 }, '2026-10-29')).toThrow()
    expect(() => slotDate({ month: 1, day: 10 }, '2026-10-2')).toThrow()
  })
})

describe('etiquetas y meses', () => {
  it('longDayLabel da «20 de diciembre» sin año', () => {
    expect(longDayLabel('2026-12-20')).toBe('20 de diciembre')
    expect(longDayLabel('2027-01-04')).toBe('4 de enero')
  })

  it('nextMonthStart cruza el año', () => {
    expect(nextMonthStart('2026-12-20')).toBe('2027-01-01')
    expect(monthStart('2027-02-28')).toBe('2027-02-01')
  })
})

describe('todayInE2eZone', () => {
  it('coincide con instantToLocal en la zona de la empresa, también cerca de la medianoche', () => {
    for (const iso of [
      '2026-10-29T18:00:00Z',
      '2027-01-01T07:30:00Z', // 31-dic 23:30 en Tijuana
      '2027-01-01T08:30:00Z', // 1-ene 00:30 en Tijuana
      '2027-03-14T10:30:00Z', // cambio de horario
    ]) {
      const now = new Date(iso)
      expect(todayInE2eZone(now)).toBe(instantToLocal(now, E2E_TIME_ZONE).date)
    }
  })
})

describe('resolveE2eToday', () => {
  const now = new Date('2027-01-01T07:30:00Z') // 31-dic-2026 23:30 en Tijuana

  it('usa E2E_TODAY cuando es una fecha ISO válida', () => {
    expect(resolveE2eToday('2026-10-31', now)).toBe('2026-10-31')
    expect(resolveE2eToday('2028-02-29', now)).toBe('2028-02-29')
  })

  it('sin variable o con un valor inválido toma hoy en la zona de la empresa', () => {
    for (const value of [
      undefined,
      '',
      '2026-1-31',
      '2026-02-30',
      '2027-02-29',
      '2026-13-01',
      'hoy',
    ]) {
      expect(resolveE2eToday(value, now), String(value)).toBe('2026-12-31')
    }
  })
})
