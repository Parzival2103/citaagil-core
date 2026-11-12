import { describe, expect, it } from 'vitest'
import { normalizar } from '@/import/filas'
import { leerMapa } from '@/import/mapa'
import type { TablasCrudas } from '@/import/tipos'

const mapa = leerMapa({
  sistema: 't',
  usuarioPorDefecto: 'p@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  valores: {
    estadoEvento: { '5': 'completado', '3': 'activo', '9': 'cancelado' },
    estadoAbono: { '11': 'aceptado', '12': 'rechazado' },
    metodo: { '*': 'CASH' },
    categoria: { Nomina: 'STAFF' },
  },
})
const f = (fila: number, valores: Record<string, string>) => ({ fila, valores })

describe('normalizar', () => {
  it('teléfono: normaliza 52+10, marca inválido y deja null el vacío', () => {
    const t: TablasCrudas = {
      clientes: [
        f(2, { clave: 'C1', nombre: 'Ana Ruiz', telefono: '526641234567' }),
        f(3, { clave: 'C2', nombre: 'Beto Paz', telefono: '123' }),
        f(4, { clave: 'C3', nombre: 'Ceci Luna', telefono: '' }),
      ],
      eventos: [],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.clientes.map((c) => [c.telefono, c.telefonoInvalido])).toEqual([
      ['6641234567', false],
      [null, true],
      [null, false],
    ])
    expect(incidencias).toEqual([])
  })

  it('valor no mapeado rechaza la fila con su motivo, sin datos personales', () => {
    const t: TablasCrudas = {
      clientes: [f(2, { clave: 'C1', nombre: 'Ana Ruiz' })],
      eventos: [f(2, { clave: 'E1', cliente: 'C1', estado: '7', fecha: '2025-07-19' })],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.eventos).toEqual([])
    expect(incidencias).toEqual([
      {
        nivel: 'rechazo',
        archivo: 'eventos',
        fila: 2,
        clave: 'E1',
        codigo: 'VALOR_NO_MAPEADO',
        motivo: 'valor no mapeado: estadoEvento=7',
      },
    ])
  })

  it('clave repetida rechaza todas sus filas', () => {
    const t: TablasCrudas = {
      clientes: [
        f(2, { clave: 'C1', nombre: 'Ana Ruiz' }),
        f(3, { clave: 'C1', nombre: 'Otra Ana' }),
      ],
      eventos: [],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.clientes).toEqual([])
    expect(incidencias.map((i) => [i.fila, i.codigo])).toEqual([
      [2, 'CLAVE_REPETIDA'],
      [3, 'CLAVE_REPETIDA'],
    ])
  })

  it('cascada: evento sin cliente, abono sin evento; un previo cuenta como existente', () => {
    const t: TablasCrudas = {
      clientes: [],
      eventos: [f(2, { clave: 'E1', cliente: 'C9', estado: '5', fecha: '2025-07-19' })],
      abonos: [
        f(2, { clave: 'A1', evento: 'E1', importe: '100', fecha: '2025-07-01', estado: '11' }),
        f(3, { clave: 'A2', evento: 'E7', importe: '100', fecha: '2025-07-01', estado: '11' }),
      ],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set(['event|E7']))
    expect(datos.abonos.map((a) => a.clave)).toEqual(['A2'])
    expect(incidencias.map((i) => [i.archivo, i.clave, i.codigo])).toEqual([
      ['eventos', 'E1', 'CASCADA'],
      ['abonos', 'A1', 'CASCADA'],
    ])
  })

  it('línea de descuento queda negativa; cantidad por defecto 1', () => {
    const t: TablasCrudas = {
      clientes: [f(2, { clave: 'C1', nombre: 'Ana Ruiz' })],
      eventos: [f(2, { clave: 'E1', cliente: 'C1', estado: '3', fecha: '2026-12-01' })],
      lineas: [
        f(2, { evento: 'E1', tipo: 'base', descripcion: 'Renta', precio_unitario: '10000' }),
        f(3, { evento: 'E1', tipo: 'descuento', descripcion: 'Promo', precio_unitario: '500' }),
      ],
    }
    const { datos } = normalizar(t, mapa, new Set())
    expect(datos.lineas.map((l) => [l.tipo, l.cantidad, l.precioUnitario])).toEqual([
      ['BASE', 1, 1_000_000n],
      ['DISCOUNT', 1, -50_000n],
    ])
  })

  it('abono rechazado o anulado sale como omitida, no como dato', () => {
    const t: TablasCrudas = {
      clientes: [f(2, { clave: 'C1', nombre: 'Ana Ruiz' })],
      eventos: [f(2, { clave: 'E1', cliente: 'C1', estado: '5', fecha: '2025-07-19' })],
      abonos: [
        f(2, { clave: 'A1', evento: 'E1', importe: '100', fecha: '2025-07-01', estado: '12' }),
      ],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.abonos).toHaveLength(1)
    expect(datos.abonos[0]!.estado).toBe('rechazado')
    expect(incidencias).toEqual([])
  })

  it('clave repetida con una fila inválida rechaza todas, una incidencia por fila', () => {
    const t: TablasCrudas = {
      clientes: [f(2, { clave: 'C1', nombre: 'Ana Ruiz' }), f(3, { clave: 'C1', nombre: 'X' })],
      eventos: [],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.clientes).toEqual([])
    expect(incidencias.map((i) => [i.fila, i.codigo])).toEqual([
      [3, 'DATO_INVALIDO'],
      [2, 'CLAVE_REPETIDA'],
    ])
  })

  it('una clave de cliente con forma de teléfono se rechaza sin repetirla en el reporte', () => {
    const t: TablasCrudas = {
      clientes: [
        f(2, { clave: '664 000 0001', nombre: 'Ana Ruiz', telefono: '6640000001' }),
        f(3, { clave: '+52 (664) 000-0002', nombre: 'Beto Paz' }),
        f(4, { clave: 'C101', nombre: 'Ceci Luna' }),
        f(5, { clave: '101', nombre: 'Dani Sol' }),
      ],
      eventos: [],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.clientes.map((c) => c.clave)).toEqual(['C101', '101'])
    expect(incidencias).toEqual([
      {
        nivel: 'rechazo',
        archivo: 'clientes',
        fila: 2,
        clave: null,
        codigo: 'CLAVE_PERSONAL',
        motivo: 'la clave parece un teléfono; usa un id del sistema anterior',
      },
      {
        nivel: 'rechazo',
        archivo: 'clientes',
        fila: 3,
        clave: null,
        codigo: 'CLAVE_PERSONAL',
        motivo: 'la clave parece un teléfono; usa un id del sistema anterior',
      },
    ])
    expect(JSON.stringify(incidencias)).not.toMatch(/664/)
  })

  it('tipo de línea heredado del prototipo, cantidad y asistentes fuera de rango', () => {
    const t: TablasCrudas = {
      clientes: [f(2, { clave: 'C1', nombre: 'Ana Ruiz' })],
      eventos: [
        f(2, {
          clave: 'E1',
          cliente: 'C1',
          estado: '3',
          fecha: '2026-12-01',
          asistentes: '2147483648',
        }),
      ],
      lineas: [
        f(2, { evento: 'E1', tipo: 'constructor', descripcion: 'X', precio_unitario: '1' }),
        f(3, {
          evento: 'E1',
          tipo: 'servicio',
          descripcion: 'Y',
          cantidad: '2147483648',
          precio_unitario: '1',
        }),
        f(4, {
          evento: 'E1',
          tipo: 'servicio',
          descripcion: 'Z',
          cantidad: '2147483647',
          precio_unitario: '1',
        }),
      ],
    }
    const { datos, incidencias } = normalizar(t, mapa, new Set())
    expect(datos.eventos[0]!.asistentes).toBeNull()
    expect(datos.lineas.map((l) => l.fila)).toEqual([4])
    expect(incidencias.map((i) => [i.archivo, i.fila, i.codigo])).toEqual([
      ['eventos', 2, 'ASISTENTES'],
      ['lineas', 2, 'DATO_INVALIDO'],
      ['lineas', 3, 'DATO_INVALIDO'],
    ])
  })
})
