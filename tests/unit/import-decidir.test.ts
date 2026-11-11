import { describe, expect, it } from 'vitest'
import { decidir, estadoFinal, etapaCliente, type Contexto } from '@/import/decidir'
import { leerMapa } from '@/import/mapa'
import type { DatosCanonicos } from '@/import/tipos'
import { localToInstant } from '@/lib/time'

const TZ = 'America/Tijuana'
const ahora = localToInstant('2026-11-07', '12:00', TZ)
const regla = { type: 'PERCENT' as const, value: 2000n }

describe('estadoFinal (tabla del diseño §4.3)', () => {
  const base = { hoy: '2026-11-07', contratado: 1_000_000n, tieneLineas: true, regla }
  it.each([
    ['cotizado', '2026-12-01', 0n, 'QUOTED', false],
    ['cotizado', '2026-12-01', 300_000n, 'CONFIRMED', true],
    ['activo', '2026-10-01', 0n, 'COMPLETED', false],
    ['activo', '2026-11-07', 199_999n, 'HOLD', false],
    ['activo', '2026-12-01', 200_000n, 'CONFIRMED', false],
    ['completado', '2026-10-01', 0n, 'COMPLETED', false],
    ['completado', '2026-12-01', 0n, 'HOLD', true],
    ['cancelado', '2026-12-01', 500_000n, 'CANCELLED', false],
  ] as const)('%s %s cobrado %s → %s', (estado, fecha, cobrado, status, conAviso) => {
    const r = estadoFinal({ ...base, estado, fecha, cobrado })
    expect(r.status).toBe(status)
    expect(r.aviso !== null).toBe(conAviso)
  })
  it('cotizado sin líneas y sin dinero queda DRAFT', () => {
    expect(estadoFinal({ ...base, tieneLineas: false, contratado: 0n, estado: 'cotizado', fecha: '2026-12-01', cobrado: 0n }).status).toBe('DRAFT')
  })
  it('contratado 0 nunca confirma por anticipo', () => {
    expect(estadoFinal({ ...base, contratado: 0n, estado: 'activo', fecha: '2026-12-01', cobrado: 100n }).status).toBe('HOLD')
  })
})

describe('etapaCliente', () => {
  it('ganado, perdido, cotizado, contactado', () => {
    expect(etapaCliente(['CANCELLED', 'COMPLETED'])).toBe('GANADO')
    expect(etapaCliente(['CANCELLED'])).toBe('PERDIDO')
    expect(etapaCliente(['QUOTED', 'DRAFT'])).toBe('COTIZADO')
    expect(etapaCliente([])).toBe('CONTACTADO')
  })
})

const mapa = leerMapa({
  sistema: 't', usuarioPorDefecto: 'p@x.test',
  formatos: { fecha: 'AAAA-MM-DD', hora: 'HH:mm', decimal: '.' },
  valores: { estadoEvento: { a: 'activo' } },
  vendedores: { '4': 'v@x.test' },
  salones: { '*': 'Jardín', T: 'Terraza' },
})
const ctx = (extra: Partial<Contexto> = {}): Contexto => ({
  ahora, hoy: '2026-11-07', timeZone: TZ, holdHours: 48,
  regla: { depositRuleType: 'PERCENT', depositRuleValue: 2000n },
  salones: new Map([
    ['Jardín', { id: 'v1', name: 'Jardín', occupancyMode: 'FULL_DAY', bufferBeforeMin: 0, bufferAfterMin: 0, depositRuleType: null, depositRuleValue: null }],
    ['Terraza', { id: 'v2', name: 'Terraza', occupancyMode: 'TIME_RANGE', bufferBeforeMin: 0, bufferAfterMin: 0, depositRuleType: null, depositRuleValue: null }],
  ]),
  usuarios: new Map([['p@x.test', { id: 'u-p', defaultCommissionBps: 0 }], ['v@x.test', { id: 'u-v', defaultCommissionBps: 1000 }]]),
  ocupadas: [], previos: new Map(), eventosPrevios: new Map(), clientesPrevios: new Map(),
  ...extra,
})
const cliente = (clave: string, telefono: string | null, extra = {}) => ({ fila: 2, clave, nombre: `Persona ${clave}`, telefono, telefonoInvalido: false, correo: null, origen: null, notas: null, creado: null, ...extra })
const evento = (clave: string, extra = {}) => ({ fila: 2, clave, cliente: 'C1', salon: '', vendedor: '', estado: 'activo' as const, fecha: '2026-12-01', inicio: null, fin: null, terminaDiaSiguiente: false, tipo: null, asistentes: null, notas: null, total: 1_000_000n, creado: null, motivoCancelacion: null, cargoCancelacion: null, ...extra })
const vacio: DatosCanonicos = { clientes: [], eventos: [], lineas: [], abonos: [], gastos: [] }

describe('decidir', () => {
  it('fusiona clientes por teléfono; sin teléfono nunca se fusionan', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', '6641234567'), cliente('C2', '6641234567'), cliente('C3', null), cliente('C4', null)] }, mapa, ctx())
    expect(plan.clientes.map((c) => [c.clave, c.alias.map((a) => a.clave), c.data.phone])).toEqual([
      ['C1', ['C2'], '6641234567'], ['C3', [], ''], ['C4', [], ''],
    ])
    expect(plan.clientes[1]!.data.notes).toBe('Importado sin teléfono')
    expect(plan.incidencias.some((i) => i.codigo === 'CLIENTE_FUSIONADO' && i.clave === 'C2')).toBe(true)
  })

  it('un cliente con el teléfono de uno importado en una corrida anterior se fusiona con él', () => {
    const d = { ...vacio, clientes: [cliente('C9', '6641234567')], eventos: [evento('E9', { cliente: 'C9' })] }
    const plan = decidir(d, mapa, ctx({ clientesPrevios: new Map([['6641234567', 'cliente-viejo']]) }))
    expect(plan.clientes).toEqual([])
    expect(plan.aliasPrevios).toEqual([expect.objectContaining({ clave: 'C9', targetId: 'cliente-viejo' })])
    expect(plan.eventos[0]!.cliente).toEqual({ existente: 'cliente-viejo' })
    expect(plan.incidencias.some((i) => i.codigo === 'CLIENTE_FUSIONADO' && i.clave === 'C9')).toBe(true)
  })

  it('evento futuro con anticipo: CONFIRMED con ocupación, vendedor del mapa y su tasa', () => {
    const d = { ...vacio, clientes: [cliente('C1', '6641234567')], eventos: [evento('E1', { vendedor: '4' })], abonos: [{ fila: 2, clave: 'A1', evento: 'E1', importe: 200_000n, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, referencia: null, nota: null, estado: 'aceptado' as const }] }
    const plan = decidir(d, mapa, ctx())
    const e = plan.eventos[0]!
    expect(e.data).toMatchObject({ status: 'CONFIRMED', venueId: 'v1', sellerId: 'u-v', commissionRateBps: 1000, timeZone: TZ, holdExpiresAt: null })
    expect(e.periodo).not.toBeNull()
    expect(e.lineas).toEqual([{ kind: 'BASE', description: 'Contratado en el sistema anterior', quantity: 1, unitAmount: 1_000_000n, amount: 1_000_000n }])
    expect(plan.abonos[0]!.data).toMatchObject({ status: 'POSTED', registeredById: 'u-v', paidAt: localToInstant('2026-10-01', '12:00', TZ) })
  })

  it('vendedor no mapeado: usuario por defecto, nota y aviso', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1', { vendedor: 'Juan' })] }, mapa, ctx())
    expect(plan.eventos[0]!.data.sellerId).toBe('u-p')
    expect(plan.eventos[0]!.data.notes).toBe('Vendedor en el sistema anterior: Juan')
  })

  it('HOLD sin abono vence en holdHours', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1')] }, mapa, ctx())
    expect(plan.eventos[0]!.data.status).toBe('HOLD')
    expect(plan.eventos[0]!.data.holdExpiresAt).toEqual(new Date(ahora.getTime() + 48 * 3_600_000))
  })

  it('dos eventos que se cruzan: entra el primero por creado', () => {
    const d = { ...vacio, clientes: [cliente('C1', null)], eventos: [
      evento('E2', { creado: { date: '2026-06-02', time: null } }),
      evento('E1', { creado: { date: '2026-06-01', time: null } }),
    ] }
    const plan = decidir(d, mapa, ctx())
    expect(plan.eventos.map((e) => e.clave)).toEqual(['E1'])
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'E2', codigo: 'CHOQUE', motivo: 'choca con el evento E1' }))
  })

  it('choca con una ocupación que ya está en la base', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1')] }, mapa, ctx({
      ocupadas: [{ venueId: 'v1', start: localToInstant('2026-12-01', '10:00', TZ), end: localToInstant('2026-12-01', '11:00', TZ), etiqueta: 'un bloqueo' }],
    }))
    expect(plan.eventos).toEqual([])
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'E1', codigo: 'CHOQUE', motivo: 'choca con un bloqueo' }))
  })

  it('salón por horario sin horas se rechaza si ocupa; cancelado sin horas entra', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [
      evento('E1', { salon: 'T' }),
      evento('E2', { salon: 'T', estado: 'cancelado' }),
    ] }, mapa, ctx())
    expect(plan.eventos.map((e) => [e.clave, e.data.status])).toEqual([['E2', 'CANCELLED']])
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'E1', codigo: 'HORARIO' }))
  })

  it('cancelado: motivo por defecto, cargo topado al contratado con aviso, abonos intactos', () => {
    const d = { ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1', { estado: 'cancelado', cargoCancelacion: 2_000_000n })], abonos: [{ fila: 2, clave: 'A1', evento: 'E1', importe: 50_000n, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, referencia: null, nota: null, estado: 'aceptado' as const }] }
    const plan = decidir(d, mapa, ctx())
    expect(plan.eventos[0]!.data).toMatchObject({ status: 'CANCELLED', cancelReason: 'Cancelado en el sistema anterior', cancellationChargeAmount: 1_000_000n, cancelledAt: ahora })
    expect(plan.eventos[0]!.periodo).toBeNull()
    expect(plan.abonos).toHaveLength(1)
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ codigo: 'CARGO_TOPADO' }))
  })

  it('evento pasado: COMPLETED con completedAt no posterior a ahora', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1', { fecha: '2026-11-06' })] }, mapa, ctx())
    expect(plan.eventos[0]!.data.status).toBe('COMPLETED')
    expect(plan.eventos[0]!.data.completedAt!.getTime()).toBeLessThanOrEqual(ahora.getTime())
  })

  it('abono con fecha futura se rechaza; rechazado/anulado se omite y suma', () => {
    const d = { ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1')], abonos: [
      { fila: 2, clave: 'A1', evento: 'E1', importe: 100n, metodo: 'CASH' as const, fecha: { date: '2026-11-08', time: null }, referencia: null, nota: null, estado: 'aceptado' as const },
      { fila: 3, clave: 'A2', evento: 'E1', importe: 700n, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, referencia: null, nota: null, estado: 'anulado' as const },
    ] }
    const plan = decidir(d, mapa, ctx())
    expect(plan.abonos).toEqual([])
    expect(plan.omitidos.abonos).toBe(700n)
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'A1', codigo: 'FECHA_FUTURA' }))
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'A2', nivel: 'omitida' }))
  })

  it('gasto de un evento que quedó QUOTED entra sin evento, en el salón del evento', () => {
    const mapaCot = leerMapa({ ...mapa, valores: { estadoEvento: { c: 'cotizado' } } })
    const d = { ...vacio, clientes: [cliente('C1', null)], eventos: [evento('E1', { estado: 'cotizado' })], gastos: [
      { fila: 2, clave: 'G1', importe: 100n, categoria: 'OTHER' as const, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, concepto: 'x', evento: 'E1', salon: '', proveedor: null, nota: null, estado: 'vigente' as const },
    ] }
    const plan = decidir(d, mapaCot, ctx())
    expect(plan.gastos[0]!.evento).toBeNull()
    expect(plan.gastos[0]!.data).toMatchObject({ venueId: 'v1', byId: 'u-p' })
  })

  it('clave ya importada: se salta y avisa si cambió', () => {
    const plan = decidir({ ...vacio, clientes: [cliente('C1', null)] }, mapa, ctx({ previos: new Map([['customer|C1', { targetId: 'cx', contentHash: 'otro' }]]) }))
    expect(plan.clientes).toEqual([])
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'C1', codigo: 'CAMBIO_NO_APLICADO' }))
  })

  it('abono o gasto ya importado que llega anulado cuenta como ya importado, no como omitido', () => {
    const previos = new Map([['payment|A1', { targetId: 'p1', contentHash: 'otro' }], ['expense|G1', { targetId: 'g1', contentHash: 'otro' }]])
    const d = { ...vacio,
      abonos: [{ fila: 2, clave: 'A1', evento: 'E1', importe: 700n, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, referencia: null, nota: null, estado: 'anulado' as const }],
      gastos: [{ fila: 2, clave: 'G1', importe: 300n, categoria: 'OTHER' as const, metodo: 'CASH' as const, fecha: { date: '2026-10-01', time: null }, concepto: 'x', evento: null, salon: '', proveedor: null, nota: null, estado: 'anulado' as const }],
    }
    const plan = decidir(d, mapa, ctx({ previos }))
    expect(plan.ya.abonos).toBe(1)
    expect(plan.ya.gastos).toBe(1)
    expect(plan.omitidos).toEqual({ abonos: 0n, gastos: 0n })
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'A1', codigo: 'CAMBIO_NO_APLICADO' }))
    expect(plan.incidencias).toContainEqual(expect.objectContaining({ clave: 'G1', codigo: 'CAMBIO_NO_APLICADO' }))
    expect(plan.incidencias.some((i) => i.nivel === 'omitida')).toBe(false)
  })
})
