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
    expect(
      occupancyOf({ venueName: 'Norte', mode: 'SHIFTS', soldDates: 0, sellableDates: 31 }),
    ).toMatchObject({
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
      { sellerId: 'u-ana', sellerName: 'Ana', contracted: 100n },
      { sellerId: null, sellerName: null, contracted: 50n },
      { sellerId: 'u-ana', sellerName: 'Ana', contracted: 20n },
    ])
    expect(rows).toEqual([
      { sellerId: 'u-ana', sellerName: 'Ana', events: 2, contracted: 120n },
      { sellerId: null, sellerName: 'Sin vendedor', events: 1, contracted: 50n },
    ])
    expect(contractedTotal([{ contracted: 100n }, { contracted: 50n }])).toBe(150n)
  })

  it('dos vendedoras con el mismo nombre son dos filas', () => {
    const rows = salesBySeller([
      { sellerId: 'u-1', sellerName: 'Ana', contracted: 80n },
      { sellerId: 'u-2', sellerName: 'Ana', contracted: 80n },
    ])
    expect(rows).toEqual([
      { sellerId: 'u-1', sellerName: 'Ana', events: 1, contracted: 80n },
      { sellerId: 'u-2', sellerName: 'Ana', events: 1, contracted: 80n },
    ])
  })

  it('el resultado puede ser negativo', () => {
    expect(operatingResult({ collected: 100n, retained: 0n, expenses: 40n, commission: 80n })).toBe(
      -20n,
    )
    expect(
      operatingResult({ collected: 100n, retained: 30n, expenses: 40n, commission: 80n }),
    ).toBe(10n)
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

  it('entrecomilla el punto y coma', () => {
    expect(csvFile(['n'], [['Ana;Luis']])).toBe('\uFEFFn\r\n"Ana;Luis"\r\n')
  })

  it('duplica las comillas internas', () => {
    expect(csvFile(['n'], [['di "hola"']])).toBe('\uFEFFn\r\n"di ""hola"""\r\n')
  })

  it('entrecomilla el retorno de carro', () => {
    expect(csvFile(['n'], [['a\rb']])).toBe('\uFEFFn\r\n"a\rb"\r\n')
  })

  it('entrecomilla el salto de línea', () => {
    expect(csvFile(['n'], [['a\nb']])).toBe('\uFEFFn\r\n"a\nb"\r\n')
  })

  it('antepone apóstrofo si el texto empieza por igual', () => {
    expect(csvFile(['n'], [['=1+1']])).toBe("\uFEFFn\r\n'=1+1\r\n")
  })

  it('antepone apóstrofo si el texto empieza por más', () => {
    expect(csvFile(['n'], [['+1']])).toBe("\uFEFFn\r\n'+1\r\n")
  })

  it('antepone apóstrofo si el texto empieza por menos y no es un importe', () => {
    expect(csvFile(['n'], [['-nota']])).toBe("\uFEFFn\r\n'-nota\r\n")
  })

  it('antepone apóstrofo si el texto empieza por arroba', () => {
    expect(csvFile(['n'], [['@cmd']])).toBe("\uFEFFn\r\n'@cmd\r\n")
  })

  it('antepone apóstrofo si el texto empieza por tabulación', () => {
    expect(csvFile(['n'], [['\tcmd']])).toBe("\uFEFFn\r\n'\tcmd\r\n")
  })

  it('antepone apóstrofo si el texto empieza por retorno de carro', () => {
    expect(csvFile(['n'], [['\r=1']])).toBe('\uFEFFn\r\n"\'\r=1"\r\n')
  })

  it('no antepone apóstrofo al importe negativo', () => {
    expect(csvFile(['importe'], [[csvMoney(-1_250_000n)]])).toBe('\uFEFFimporte\r\n-12500,00\r\n')
  })
})
