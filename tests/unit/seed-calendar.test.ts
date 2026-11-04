import { expect, it } from 'vitest'
import {
  buildHistoryMonths,
  densityForMonth,
  eventsPerMonth,
  paymentSchedule,
  pickEventDateInMonth,
} from '../../scripts/dev/seed/calendar'
import { createRng } from '../../scripts/dev/seed/rng'

it('junio y diciembre son high; febrero mid o low', () => {
  expect(densityForMonth(6)).toBe('high')
  expect(densityForMonth(12)).toBe('high')
  expect(['mid', 'low']).toContain(densityForMonth(2))
})

it('eventsPerMonth respeta bandas', () => {
  const rng = createRng(1)
  const n = eventsPerMonth('high', rng)
  expect(n).toBeGreaterThanOrEqual(22)
  expect(n).toBeLessThanOrEqual(28)
})

it('eventsPerMonth escala con scale y siempre deja al menos uno', () => {
  const rng = createRng(5)
  expect(eventsPerMonth('low', rng, 0.15)).toBeGreaterThanOrEqual(1)
  expect(eventsPerMonth('low', rng, 0.15)).toBeLessThanOrEqual(2)
})

it('buildHistoryMonths es relativo a today', () => {
  const months = buildHistoryMonths({
    todayLocalDate: '2026-10-29',
    monthsBack: 3,
    timeZone: 'America/Tijuana',
  })
  expect(months.map((m) => m.yearMonth)).toEqual(['2026-08', '2026-09', '2026-10'])
  expect(months.map((m) => m.band)).toEqual(['high', 'mid', 'mid'])
})

it('buildHistoryMonths cruza el año', () => {
  const months = buildHistoryMonths({
    todayLocalDate: '2027-02-10',
    monthsBack: 4,
    timeZone: 'America/Tijuana',
  })
  expect(months.map((m) => m.yearMonth)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
})

it('pickEventDateInMonth no pasa de hoy en el mes en curso', () => {
  const rng = createRng(11)
  for (let i = 0; i < 50; i += 1) {
    expect(pickEventDateInMonth('2026-10', rng, '2026-10-03') <= '2026-10-03').toBe(true)
  }
  const old = pickEventDateInMonth('2026-09', rng, '2026-10-03')
  expect(old >= '2026-09-01' && old <= '2026-09-30').toBe(true)
})

it('paymentSchedule suma el total y cae en el rango', () => {
  const rng = createRng(7)
  const parts = paymentSchedule({
    createdLocal: '2026-01-10',
    eventDate: '2026-03-15',
    totalCents: 10_000_00n,
    rng,
  })
  expect(parts.length).toBeGreaterThanOrEqual(2)
  expect(parts.reduce((s, p) => s + p.amountCents, 0n)).toBe(10_000_00n)
  for (const p of parts) {
    expect(p.amountCents > 0n).toBe(true)
    expect(p.paidAtLocal >= '2026-01-10').toBe(true)
    expect(p.paidAtLocal <= '2026-03-15').toBe(true)
  }
})

it('paymentSchedule redondea a múltiplos de $50 y ordena fechas', () => {
  const rng = createRng(21)
  const parts = paymentSchedule({
    createdLocal: '2026-01-01',
    eventDate: '2026-01-20',
    totalCents: 9_000_00n,
    rng,
  })
  expect(parts.length).toBeGreaterThanOrEqual(2)
  expect(parts.length).toBeLessThanOrEqual(4)
  for (const p of parts) expect(p.amountCents % 50_00n).toBe(0n)
  const dates = parts.map((p) => p.paidAtLocal)
  expect([...dates].sort()).toEqual(dates)
})

it('--seed fijo reproduce conteos', () => {
  const a = eventsPerMonth('mid', createRng(42))
  const b = eventsPerMonth('mid', createRng(42))
  expect(a).toBe(b)
  expect(
    paymentSchedule({
      createdLocal: '2026-01-01',
      eventDate: '2026-02-01',
      totalCents: 5_000_00n,
      rng: createRng(42),
    }),
  ).toEqual(
    paymentSchedule({
      createdLocal: '2026-01-01',
      eventDate: '2026-02-01',
      totalCents: 5_000_00n,
      rng: createRng(42),
    }),
  )
})
