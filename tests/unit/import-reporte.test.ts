import { describe, expect, it } from 'vitest'
import type { PlanImport } from '@/import/decidir'
import { armarReporte, centavosAPesos, codigoSalida, resumenTexto } from '@/import/reporte'

describe('reporte', () => {
  it('pesos sin number', () => {
    expect(centavosAPesos(125_050n)).toBe('1250.50')
    expect(centavosAPesos(5n)).toBe('0.05')
    expect(centavosAPesos(-100n)).toBe('-1.00')
  })
  it('código de salida', () => {
    const r = (incidencias: unknown[], error: string | null = null) =>
      ({ incidencias, error }) as never
    expect(codigoSalida(r([]))).toBe(0)
    expect(codigoSalida(r([{ nivel: 'omitida' }]))).toBe(0)
    expect(codigoSalida(r([{ nivel: 'aviso' }]))).toBe(3)
    expect(codigoSalida(r([], 'falló'))).toBe(1)
  })
  it('cuenta los cancelados con dinero y su suma', () => {
    const ev = (clave: string, status: string) => ({ clave, data: { status }, lineas: [] })
    const ab = (clave: string, evento: string, amount: bigint, status: string) => ({
      clave,
      evento: { nuevo: evento },
      data: { amount, method: 'CASH', status },
    })
    const plan = {
      clientes: [],
      aliasPrevios: [],
      gastos: [],
      incidencias: [],
      omitidos: { abonos: 0n, gastos: 0n },
      ya: { clientes: 0, eventos: 0, abonos: 0, gastos: 0 },
      eventos: [ev('E1', 'CANCELLED'), ev('E2', 'CANCELLED'), ev('E3', 'CONFIRMED')],
      abonos: [
        ab('A1', 'E1', 50_000n, 'POSTED'),
        ab('A2', 'E1', 25_050n, 'POSTED'),
        ab('A3', 'E2', 999n, 'PENDING_REVIEW'),
        ab('A4', 'E3', 100n, 'POSTED'),
      ],
    } as unknown as PlanImport
    const z = { clientes: 0, eventos: 0, abonos: 0, gastos: 0 }
    const base = {
      runId: 'r',
      sistema: 's',
      modo: 'check' as const,
      inicio: new Date(0),
      fin: new Date(0),
      version: '1',
      leidas: z,
      incidencias: [],
      ya: z,
      rechazadosImporte: { abonos: 0n, gastos: 0n },
    }
    const r = armarReporte({ ...base, plan })
    expect(r.canceladosConDinero).toEqual({ eventos: 1, suma: '750.50' })
    expect(Object.keys(r).slice(0, 2)).toEqual(['v', 'runId'])
    expect(armarReporte({ ...base, plan: null }).canceladosConDinero).toEqual({
      eventos: 0,
      suma: '0.00',
    })
  })
  it('el resumen de check advierte lo que check no ve', () => {
    const z = { clientes: 0, eventos: 0, abonos: 0, gastos: 0 }
    const base = {
      runId: 'r',
      sistema: 's',
      inicio: new Date(0),
      fin: new Date(0),
      version: '1',
      leidas: z,
      plan: null,
      incidencias: [],
      ya: z,
      rechazadosImporte: { abonos: 0n, gastos: 0n },
    }
    const linea =
      'check no ve la base: choques, salones, correos, estados finales y omitidas se revisan con run --dry-run'
    expect(resumenTexto(armarReporte({ ...base, modo: 'check' })).split('\n')).toContain(linea)
    expect(resumenTexto(armarReporte({ ...base, modo: 'dry-run' }))).not.toContain('check no ve')
  })
})
