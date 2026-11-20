import { describe, expect, it } from 'vitest'
import {
  addLocalDays,
  computePeriod,
  instantToLocal,
  isValidLocalDate,
  isValidTimeZone,
  localToInstant,
} from '@/lib/time'

const TJ = 'America/Tijuana'
const hours = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3_600_000

describe('localToInstant', () => {
  it('Tijuana en invierno es UTC-8', () => {
    expect(localToInstant('2026-01-15', '10:00', TJ).toISOString()).toBe('2026-01-15T18:00:00.000Z')
  })
  it('Tijuana en verano es UTC-7 (observa DST de EE. UU.)', () => {
    expect(localToInstant('2026-07-15', '10:00', TJ).toISOString()).toBe('2026-07-15T17:00:00.000Z')
  })
  it('hora inexistente 02:30 del 8-mar-2026 se desplaza a 03:00', () => {
    const d = localToInstant('2026-03-08', '02:30', TJ)
    expect(instantToLocal(d, TJ)).toEqual({ date: '2026-03-08', time: '03:00' })
  })
  it('hora ambigua 01:30 del 1-nov-2026 toma la primera ocurrencia (UTC-7)', () => {
    expect(localToInstant('2026-11-01', '01:30', TJ).toISOString()).toBe('2026-11-01T08:30:00.000Z')
  })
  it('Mexico_City sin DST desde 2022', () => {
    expect(localToInstant('2026-07-15', '10:00', 'America/Mexico_City').toISOString()).toBe(
      '2026-07-15T16:00:00.000Z',
    )
  })
})

describe('computePeriod', () => {
  const base = { timeZone: TJ, bufferBeforeMin: 0, bufferAfterMin: 0 }
  it('FULL_DAY dura 24 h y ignora montaje y limpieza: es el día local exacto (CA-14)', () => {
    const p = computePeriod({ ...base, mode: 'FULL_DAY', eventDate: '2026-11-14' })
    expect(hours(p.start, p.end)).toBe(24)
    const q = computePeriod({
      ...base,
      mode: 'FULL_DAY',
      eventDate: '2026-11-14',
      bufferBeforeMin: 120,
      bufferAfterMin: 120,
    })
    expect(q).toEqual(p)
    expect(instantToLocal(q.start, TJ)).toEqual({ date: '2026-11-14', time: '00:00' })
    expect(instantToLocal(q.end, TJ)).toEqual({ date: '2026-11-15', time: '00:00' })
  })
  it('FULL_DAY de días seguidos con buffers es contiguo: el fin de uno es el inicio del otro', () => {
    const buffers = { bufferBeforeMin: 120, bufferAfterMin: 120 }
    const a = computePeriod({ ...base, ...buffers, mode: 'FULL_DAY', eventDate: '2026-11-14' })
    const b = computePeriod({ ...base, ...buffers, mode: 'FULL_DAY', eventDate: '2026-11-15' })
    expect(a.end.getTime()).toBe(b.start.getTime())
  })
  it('FULL_DAY en cambio de horario con buffers sigue durando 23 o 25 h', () => {
    const buffers = { bufferBeforeMin: 120, bufferAfterMin: 120 }
    const marzo = computePeriod({ ...base, ...buffers, mode: 'FULL_DAY', eventDate: '2026-03-08' })
    const noviembre = computePeriod({
      ...base,
      ...buffers,
      mode: 'FULL_DAY',
      eventDate: '2026-11-01',
    })
    expect(hours(marzo.start, marzo.end)).toBe(23)
    expect(hours(noviembre.start, noviembre.end)).toBe(25)
  })
  it('FULL_DAY en cambio de horario dura 23 o 25 h', () => {
    expect(
      hours(
        ...(Object.values(
          computePeriod({ ...base, mode: 'FULL_DAY', eventDate: '2026-03-08' }),
        ) as [Date, Date]),
      ),
    ).toBe(23)
    expect(
      hours(
        ...(Object.values(
          computePeriod({ ...base, mode: 'FULL_DAY', eventDate: '2026-11-01' }),
        ) as [Date, Date]),
      ),
    ).toBe(25)
  })
  it('TIME_RANGE 20:00–02:00 cruza medianoche', () => {
    const p = computePeriod({
      ...base,
      mode: 'TIME_RANGE',
      eventDate: '2026-11-14',
      startLocal: '20:00',
      endLocal: '02:00',
      endsNextDay: true,
    })
    expect(hours(p.start, p.end)).toBe(6)
    expect(instantToLocal(p.end, TJ)).toEqual({ date: '2026-11-15', time: '02:00' })
  })
  it('buffers amplían el intervalo', () => {
    const p = computePeriod({
      ...base,
      mode: 'TIME_RANGE',
      eventDate: '2026-11-14',
      startLocal: '20:00',
      endLocal: '23:00',
      bufferBeforeMin: 60,
      bufferAfterMin: 30,
    })
    expect(instantToLocal(p.start, TJ).time).toBe('19:00')
    expect(instantToLocal(p.end, TJ).time).toBe('23:30')
  })
  it('rechaza fin ≤ inicio sin endsNextDay y duración > 7 días', () => {
    expect(() =>
      computePeriod({
        ...base,
        mode: 'TIME_RANGE',
        eventDate: '2026-11-14',
        startLocal: '20:00',
        endLocal: '18:00',
      }),
    ).toThrow()
  })

  it('valida el horario antes de sumar buffers: invertido o corto falla aunque los buffers lo alarguen', () => {
    expect(() =>
      computePeriod({
        ...base,
        bufferBeforeMin: 60,
        bufferAfterMin: 60,
        mode: 'TIME_RANGE',
        eventDate: '2026-11-14',
        startLocal: '18:00',
        endLocal: '17:00',
      }),
    ).toThrow('El fin debe ser posterior al inicio')
    expect(() =>
      computePeriod({
        ...base,
        bufferAfterMin: 30,
        mode: 'TIME_RANGE',
        eventDate: '2026-11-14',
        startLocal: '10:00',
        endLocal: '10:10',
      }),
    ).toThrow('El fin debe ser posterior al inicio')
  })
})

describe('utilidades', () => {
  it('addLocalDays cruza mes', () => {
    expect(addLocalDays('2026-01-31', 1)).toBe('2026-02-01')
  })
  it('valida zonas', () => {
    expect(isValidTimeZone(TJ)).toBe(true)
    expect(isValidTimeZone('Marte/Base')).toBe(false)
  })
})

describe('fechas civiles (C-3)', () => {
  it('isValidLocalDate acepta solo fechas que existen', () => {
    expect(isValidLocalDate('2028-02-29')).toBe(true)
    expect(isValidLocalDate('2030-03-16')).toBe(true)
    expect(isValidLocalDate('2030-02-29')).toBe(false)
    expect(isValidLocalDate('2030-02-31')).toBe(false)
    expect(isValidLocalDate('2030-13-01')).toBe(false)
    expect(isValidLocalDate('2030-00-10')).toBe(false)
    expect(isValidLocalDate('2030-3-16')).toBe(false)
  })
  it('las conversiones rechazan una fecha inexistente en vez de desbordarla', () => {
    expect(() => addLocalDays('2030-02-31', 1)).toThrow('Fecha inválida')
    expect(() =>
      computePeriod({
        mode: 'FULL_DAY',
        eventDate: '2030-02-31',
        timeZone: TJ,
        bufferBeforeMin: 0,
        bufferAfterMin: 0,
      }),
    ).toThrow('Fecha inválida')
  })
})
