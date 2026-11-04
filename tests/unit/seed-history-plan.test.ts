import { describe, expect, it } from 'vitest'
import { buildHistoryMonths, eventsPerMonth } from '../../scripts/dev/seed/calendar'
import { createRng } from '../../scripts/dev/seed/rng'

/**
 * Plan puro del historial: misma semilla y mismo `today` reproducen el mismo número de eventos.
 * No toca la base; la prueba db comprueba la inserción.
 */
describe('plan de historial', () => {
  it('con seed 42 y 7 meses planifica entre 80 y 200 eventos', () => {
    const months = buildHistoryMonths({
      todayLocalDate: '2026-10-29',
      monthsBack: 7,
      timeZone: 'America/Tijuana',
    })
    const rng = createRng(42)
    const total = months.reduce((sum, month) => sum + eventsPerMonth(month.band, rng), 0)
    expect(total).toBeGreaterThanOrEqual(80)
    expect(total).toBeLessThanOrEqual(200)
  })

  it('reproduce el mismo plan con la misma semilla', () => {
    const plan = (seed: number) => {
      const months = buildHistoryMonths({
        todayLocalDate: '2026-10-29',
        monthsBack: 7,
        timeZone: 'America/Tijuana',
      })
      const rng = createRng(seed)
      return months.map((month) => eventsPerMonth(month.band, rng))
    }
    expect(plan(42)).toEqual(plan(42))
    expect(plan(42)).not.toEqual(plan(43))
  })

  it('la escala de prueba reduce el plan sin dejar meses vacíos', () => {
    const months = buildHistoryMonths({
      todayLocalDate: '2026-10-29',
      monthsBack: 3,
      timeZone: 'America/Tijuana',
    })
    const rng = createRng(7)
    const total = months.reduce((sum, month) => sum + eventsPerMonth(month.band, rng, 0.15), 0)
    expect(total).toBeGreaterThanOrEqual(months.length)
    expect(total).toBeLessThan(10)
  })
})
