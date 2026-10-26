import { describe, expect, it } from 'vitest'
import { csvFile, csvMoney, parseExportRange } from '@/modules/reports/domain/csv'
import { occupancyOf, occupancyPercent } from '@/modules/reports/domain/occupancy'
import { contractedTotal, operatingResult, salesBySeller } from '@/modules/reports/domain/sales'
import { dateInWindow, rollingWindow } from '@/modules/reports/domain/window'

describe('ventanas', () => {
  it('7 fechas caben en 30 y ambas incluyen hoy', () => {
    const week = rollingWindow('2026-10-26', 7)
    const month = rollingWindow('2026-10-26', 30)
    expect(week).toEqual({ from: '2026-10-26', to: '2026-11-01' })
    expect(month).toEqual({ from: '2026-10-26', to: '2026-11-24' })
    expect(dateInWindow(week.to, month)).toBe(true)
    expect(dateInWindow('2026-11-02', week)).toBe(false)
    expect(dateInWindow('2026-11-02', month)).toBe(true)
  })
})

describe('ocupación', () => {
  it('el medio sube y cero vendibles no tiene porcentaje', () => {
    expect(occupancyPercent(1, 8)).toBe(13)
    expect(occupancyPercent(8, 30)).toBe(27)
    expect(occupancyPercent(0, 0)).toBeNull()
  })

  it('por turnos no inventa un porcentaje', () => {
    expect(occupancyOf({ venueName: 'Norte', mode: 'SHIFTS', soldDates: 0, sellableDates: 31 })).toMatchObject({
      soldDates: null,
      sellableDates: null,
      percent: null,
      note: 'Este salón se renta por turnos y todavía no se aparta desde la app.',
    })
  })
})

describe('venta', () => {
  it('agrupa por el vendedor actual y separa al que no tiene', () => {
    const rows = salesBySeller([
      { sellerName: 'Ana', contracted: 100n },
      { sellerName: null, contracted: 50n },
      { sellerName: 'Ana', contracted: 20n },
    ])
    expect(rows).toEqual([
      { sellerName: 'Ana', events: 2, contracted: 120n },
      { sellerName: 'Sin vendedor', events: 1, contracted: 50n },
    ])
    expect(contractedTotal([{ contracted: 100n }, { contracted: 50n }])).toBe(150n)
  })

  it('el resultado puede ser negativo', () => {
    expect(operatingResult({ collected: 100n, expenses: 40n, commission: 80n })).toBe(-20n)
  })
})

describe('csv', () => {
  it('lleva marca, separador y coma decimal con signo', () => {
    const file = csvFile(['importe'], [[csvMoney(1_250_000n)], [csvMoney(-30_000n)]])
    expect(file.startsWith('\uFEFF')).toBe(true)
    expect(file).toContain('importe\r\n12500,00\r\n-300,00\r\n')
    expect(file).not.toContain('12.500')
  })

  it('rechaza un rango al revés', () => {
    expect(() => parseExportRange('2026-11-01', '2026-10-01', 'America/Tijuana')).toThrow(
      'Indica un rango de fechas válido',
    )
  })
})
