import { ValidationError } from '@/lib/errors'
import { hashRequest } from '@/lib/idempotency'
import { localToInstant } from '@/lib/time'
import { contracted, depositRuleFor, minDeposit } from '@/modules/payments/domain/balance'
import { periodFor, SHIFTS_UNSUPPORTED, slotTimesFor } from '@/modules/scheduling/period'
import { traducirValor, type Mapa } from './mapa'
import type { DatosCanonicos, EstadoEvento, FechaHora, Incidencia } from './tipos'
import type { ExpenseCategory } from '@/generated/prisma/enums'

export type SalonCtx = {
  id: string
  name: string
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  bufferBeforeMin: number
  bufferAfterMin: number
  depositRuleType: 'PERCENT' | 'FIXED' | null
  depositRuleValue: bigint | null
}
export type Contexto = {
  ahora: Date
  hoy: string
  timeZone: string
  holdHours: number
  regla: { depositRuleType: 'PERCENT' | 'FIXED'; depositRuleValue: bigint }
  salones: Map<string, SalonCtx> // por nombre exacto, sin archivados
  usuarios: Map<string, { id: string; defaultCommissionBps: number }> // por correo en minúsculas
  ocupadas: { venueId: string; start: Date; end: Date; etiqueta: string }[]
  previos: Map<string, { targetId: string; contentHash: string }> // `${entity}|${clave}`
  eventosPrevios: Map<string, { venueId: string; status: string; sellerId: string }> // por id
  clientesPrevios: Map<string, string> // teléfono normalizado → id de un cliente importado antes con este `sistema` (sin los de teléfono vacío)
}
export type Ref = { nuevo: string } | { existente: string }
export type ClienteNuevo = {
  clave: string
  hash: string
  alias: { clave: string; hash: string }[]
  data: {
    name: string
    phone: string
    email: string | null
    origin: string | null
    notes: string | null
    pipelineStage: 'CONTACTADO' | 'COTIZADO' | 'GANADO' | 'PERDIDO'
    createdAt: Date
  }
}
export type EventoNuevo = {
  clave: string
  hash: string
  cliente: Ref
  venueName: string
  periodo: { start: Date; end: Date } | null
  data: {
    venueId: string
    sellerId: string
    commissionRateBps: number
    status: 'DRAFT' | 'QUOTED' | 'HOLD' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'
    eventDate: string
    startLocal: string | null
    endLocal: string | null
    endsNextDay: boolean
    timeZone: string
    attendees: number | null
    type: string | null
    notes: string | null
    holdExpiresAt: Date | null
    completedAt: Date | null
    cancelledAt: Date | null
    cancelReason: string | null
    cancellationChargeAmount: bigint | null
    createdAt: Date
  }
  lineas: {
    kind: 'BASE' | 'PACKAGE' | 'SERVICE' | 'DISCOUNT'
    description: string
    quantity: number
    unitAmount: bigint
    amount: bigint
  }[]
}
export type AbonoNuevo = {
  clave: string
  hash: string
  evento: Ref
  data: {
    amount: bigint
    method: 'CASH' | 'TRANSFER' | 'OTHER'
    paidAt: Date
    reference: string | null
    note: string | null
    status: 'POSTED' | 'PENDING_REVIEW'
    registeredById: string
  }
}
export type GastoNuevo = {
  clave: string
  hash: string
  evento: Ref | null
  data: {
    amount: bigint
    category: ExpenseCategory
    method: 'CASH' | 'TRANSFER' | 'OTHER'
    spentAt: Date
    venueId: string | null
    concept: string
    supplierName: string | null
    note: string | null
    byId: string
  }
}
export type Entidad = 'clientes' | 'eventos' | 'abonos' | 'gastos'
export type Conteo = {
  leidas: number
  entran: number
  yaImportadas: number
  omitidas: number
  rechazadas: number
  avisos: number
}
export type PlanImport = {
  clientes: ClienteNuevo[]
  eventos: EventoNuevo[]
  abonos: AbonoNuevo[]
  gastos: GastoNuevo[]
  aliasPrevios: { clave: string; hash: string; targetId: string }[] // claves nuevas fusionadas con un cliente de una corrida anterior
  incidencias: Incidencia[]
  omitidos: { abonos: bigint; gastos: bigint } // suma en centavos de lo omitido
  ya: Record<Entidad, number> // claves que ya estaban en import_records
}

const OCUPA = new Set(['HOLD', 'CONFIRMED', 'COMPLETED'])

export function estadoFinal(p: {
  estado: EstadoEvento
  fecha: string
  hoy: string
  cobrado: bigint
  contratado: bigint
  tieneLineas: boolean
  regla: { type: 'PERCENT' | 'FIXED'; value: bigint }
}) {
  let aviso: string | null = null
  let estado = p.estado
  if (estado === 'cotizado' && p.cobrado > 0n) {
    estado = 'activo'
    aviso = 'cotizado con dinero: se trata como activo'
  }
  if (estado === 'completado' && p.fecha >= p.hoy) {
    estado = 'activo'
    aviso = 'completado con fecha de hoy o futura: se trata como activo'
  }
  if (estado === 'cancelado') return { status: 'CANCELLED' as const, aviso }
  if (estado === 'cotizado')
    return { status: p.tieneLineas ? ('QUOTED' as const) : ('DRAFT' as const), aviso }
  if (p.fecha < p.hoy) return { status: 'COMPLETED' as const, aviso }
  const min = minDeposit(p.regla, p.contratado)
  return {
    status: min !== null && p.cobrado >= min ? ('CONFIRMED' as const) : ('HOLD' as const),
    aviso,
  }
}

export function etapaCliente(estados: string[]) {
  if (estados.some((s) => OCUPA.has(s))) return 'GANADO' as const
  if (estados.length > 0 && estados.every((s) => s === 'CANCELLED')) return 'PERDIDO' as const
  if (estados.some((s) => s === 'DRAFT' || s === 'QUOTED')) return 'COTIZADO' as const
  return 'CONTACTADO' as const
}

const orden = (a: { creado: FechaHora | null; clave: string }, b: typeof a) => {
  const ka = a.creado ? `${a.creado.date} ${a.creado.time ?? '12:00'}` : '9999'
  const kb = b.creado ? `${b.creado.date} ${b.creado.time ?? '12:00'}` : '9999'
  return ka < kb ? -1 : ka > kb ? 1 : a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0
}

export function decidir(datos: DatosCanonicos, mapa: Mapa, ctx: Contexto): PlanImport {
  const inc: Incidencia[] = []
  const tz = ctx.timeZone
  const instante = (f: FechaHora | null) =>
    f ? localToInstant(f.date, f.time ?? '12:00', tz) : ctx.ahora
  /** Abonos y gastos: hoy sin hora (las 12:00) no puede quedar en el futuro; como en la app, hoy → ahora. */
  const hasta = (f: FechaHora) => {
    const t = instante(f)
    return t.getTime() > ctx.ahora.getTime() ? ctx.ahora : t
  }
  const porDefecto = ctx.usuarios.get(mapa.usuarioPorDefecto)!
  const ya: Record<Entidad, number> = { clientes: 0, eventos: 0, abonos: 0, gastos: 0 }
  /** Huella de la fila sin su número: reordenar el archivo no es un cambio. */
  const huella = (x: object) =>
    hashRequest(
      JSON.parse(
        JSON.stringify(x, (k, v) =>
          k === 'fila' ? undefined : typeof v === 'bigint' ? v.toString() : v,
        ),
      ),
    )
  /** `true` = seguir creando; `false` = ya importado (con aviso si cambió). */
  const nueva = (
    entity: string,
    archivo: Incidencia['archivo'],
    fila: number,
    clave: string,
    hash: string,
  ) => {
    const prev = ctx.previos.get(`${entity}|${clave}`)
    if (!prev) return true
    ya[archivo as Entidad] += 1
    if (prev.contentHash !== hash)
      inc.push({
        nivel: 'aviso',
        archivo,
        fila,
        clave,
        codigo: 'CAMBIO_NO_APLICADO',
        motivo: 'cambió en el archivo; no se actualiza',
      })
    return false
  }
  const rechazo = (
    archivo: Incidencia['archivo'],
    fila: number,
    clave: string | null,
    codigo: string,
    motivo: string,
  ) => inc.push({ nivel: 'rechazo', archivo, fila, clave, codigo, motivo })
  const aviso = (
    archivo: Incidencia['archivo'],
    fila: number,
    clave: string | null,
    codigo: string,
    motivo: string,
  ) => inc.push({ nivel: 'aviso', archivo, fila, clave, codigo, motivo })

  // ---- Clientes (§4.2) ----
  const refCliente = new Map<string, Ref>()
  for (const c of datos.clientes) {
    const prev = ctx.previos.get(`customer|${c.clave}`)
    if (prev) refCliente.set(c.clave, { existente: prev.targetId })
  }
  const clientes: ClienteNuevo[] = []
  const aliasPrevios: PlanImport['aliasPrevios'] = []
  const porTelefono = new Map<string, ClienteNuevo>()
  for (const c of [...datos.clientes].sort(orden)) {
    const hash = huella(c)
    if (!nueva('customer', 'clientes', c.fila, c.clave, hash)) continue
    if (c.telefonoInvalido)
      aviso('clientes', c.fila, c.clave, 'SIN_TELEFONO', 'teléfono inválido; entra sin teléfono')
    else if (!c.telefono)
      aviso('clientes', c.fila, c.clave, 'SIN_TELEFONO', 'sin teléfono; entra sin teléfono')
    // §4.2: la fusión por teléfono también alcanza a los clientes de corridas anteriores del mismo `sistema`.
    const previoTel = c.telefono ? ctx.clientesPrevios.get(c.telefono) : undefined
    if (previoTel) {
      aliasPrevios.push({ clave: c.clave, hash, targetId: previoTel })
      refCliente.set(c.clave, { existente: previoTel })
      aviso(
        'clientes',
        c.fila,
        c.clave,
        'CLIENTE_FUSIONADO',
        'mismo teléfono que un cliente de una importación anterior; se fusiona',
      )
      continue
    }
    if (c.telefono && porTelefono.has(c.telefono)) {
      const dueño = porTelefono.get(c.telefono)!
      dueño.alias.push({ clave: c.clave, hash })
      refCliente.set(c.clave, { nuevo: dueño.clave })
      aviso(
        'clientes',
        c.fila,
        c.clave,
        'CLIENTE_FUSIONADO',
        `mismo teléfono que ${dueño.clave}; se fusiona`,
      )
      continue
    }
    const correoOk = c.correo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.correo) ? c.correo : null
    if (c.correo && !correoOk)
      aviso('clientes', c.fila, c.clave, 'CORREO', 'correo inválido; se descarta')
    const notas = c.telefono
      ? c.notas
      : ['Importado sin teléfono', c.notas].filter(Boolean).join('\n')
    const nuevo: ClienteNuevo = {
      clave: c.clave,
      hash,
      alias: [],
      data: {
        name: c.nombre,
        phone: c.telefono ?? '',
        email: correoOk,
        origin: c.origen,
        notes: notas,
        pipelineStage: 'CONTACTADO',
        createdAt: instante(c.creado),
      },
    }
    clientes.push(nuevo)
    refCliente.set(c.clave, { nuevo: c.clave })
    if (c.telefono) porTelefono.set(c.telefono, nuevo)
  }

  // ---- Eventos (§4.3, §4.4) ----
  const lineasDe = new Map<string, typeof datos.lineas>()
  for (const l of datos.lineas) lineasDe.set(l.evento, [...(lineasDe.get(l.evento) ?? []), l])
  const cobradoDe = new Map<string, bigint>()
  for (const a of datos.abonos)
    if (a.estado === 'aceptado' && a.fecha.date <= ctx.hoy)
      cobradoDe.set(a.evento, (cobradoDe.get(a.evento) ?? 0n) + a.importe)

  const eventos: EventoNuevo[] = []
  const aceptadas: { venueId: string; start: Date; end: Date; clave: string }[] = []
  for (const e of [...datos.eventos].sort(orden)) {
    const hash = huella({ e, lineas: lineasDe.get(e.clave) ?? [] })
    if (!nueva('event', 'eventos', e.fila, e.clave, hash)) continue
    // Un cliente de una corrida anterior puede no venir en este clientes.csv.
    const previoCliente = ctx.previos.get(`customer|${e.cliente}`)
    const cliente: Ref | undefined =
      refCliente.get(e.cliente) ??
      (previoCliente ? { existente: previoCliente.targetId } : undefined)
    if (!cliente) {
      rechazo('eventos', e.fila, e.clave, 'CASCADA', 'su cliente no entró')
      continue
    }
    const nombreSalon = traducirValor(mapa.salones, e.salon)
    const salon = nombreSalon ? ctx.salones.get(nombreSalon) : undefined
    if (!salon) {
      rechazo('eventos', e.fila, e.clave, 'VALOR_NO_MAPEADO', `valor no mapeado: salon=${e.salon}`)
      continue
    }
    const correo = e.vendedor === '' ? undefined : mapa.vendedores[e.vendedor]
    const vendedor = (correo && ctx.usuarios.get(correo)) || porDefecto
    let notas = e.notas
    if (!correo && e.vendedor !== '') {
      notas = [e.notas, `Vendedor en el sistema anterior: ${e.vendedor}`].filter(Boolean).join('\n')
      aviso(
        'eventos',
        e.fila,
        e.clave,
        'VENDEDOR_POR_DEFECTO',
        'vendedor no mapeado; va al usuario por defecto',
      )
    }
    const filasLinea = lineasDe.get(e.clave) ?? []
    const lineas =
      filasLinea.length > 0
        ? filasLinea.map((l) => ({
            kind: l.tipo,
            description: l.descripcion,
            quantity: l.cantidad,
            unitAmount: l.precioUnitario,
            amount: l.precioUnitario * BigInt(l.cantidad),
          }))
        : e.total !== null && e.total > 0n
          ? [
              {
                kind: 'BASE' as const,
                description: 'Contratado en el sistema anterior',
                quantity: 1,
                unitAmount: e.total,
                amount: e.total,
              },
            ]
          : []
    const contratado = contracted(lineas.map((l) => ({ amount: l.amount })))
    // Descuentos mayores que las líneas: la app no admite un contratado negativo. Sus abonos y gastos caen en cascada.
    if (contratado < 0n) {
      rechazo('eventos', e.fila, e.clave, 'CONTRATADO_NEGATIVO', 'el contratado queda negativo')
      continue
    }
    if (filasLinea.length > 0 && e.total !== null && e.total !== contratado)
      aviso(
        'eventos',
        e.fila,
        e.clave,
        'TOTAL',
        'el total no cuadra con las líneas; se usan las líneas',
      )
    const regla = depositRuleFor(salon, ctx.regla)
    const { status, aviso: av } = estadoFinal({
      estado: e.estado,
      fecha: e.fecha,
      hoy: ctx.hoy,
      cobrado: cobradoDe.get(e.clave) ?? 0n,
      contratado,
      tieneLineas: lineas.length > 0,
      regla,
    })
    if (av) aviso('eventos', e.fila, e.clave, 'ESTADO', av)
    const times = slotTimesFor(salon.occupancyMode, {
      startLocal: e.inicio ?? undefined,
      endLocal: e.fin ?? undefined,
      endsNextDay: e.terminaDiaSiguiente,
    })
    let periodo: { start: Date; end: Date } | null = null
    if (OCUPA.has(status)) {
      if (salon.occupancyMode === 'SHIFTS') {
        rechazo('eventos', e.fila, e.clave, 'HORARIO', SHIFTS_UNSUPPORTED)
        continue
      }
      try {
        periodo = periodFor(salon, { date: e.fecha, ...times, timeZone: tz })
      } catch (err) {
        if (err instanceof ValidationError) {
          rechazo('eventos', e.fila, e.clave, 'HORARIO', err.message)
          continue
        }
        throw err
      }
      const p = periodo
      const choque = aceptadas.find(
        (o) => o.venueId === salon.id && o.start < p.end && p.start < o.end,
      )
      const choqueBase = ctx.ocupadas.find(
        (o) => o.venueId === salon.id && o.start < p.end && p.start < o.end,
      )
      if (choque) {
        rechazo('eventos', e.fila, e.clave, 'CHOQUE', `choca con el evento ${choque.clave}`)
        continue
      }
      if (choqueBase) {
        rechazo('eventos', e.fila, e.clave, 'CHOQUE', `choca con ${choqueBase.etiqueta}`)
        continue
      }
      aceptadas.push({ venueId: salon.id, start: p.start, end: p.end, clave: e.clave })
      if (contratado === 0n)
        aviso('eventos', e.fila, e.clave, 'SIN_CONTRATADO', 'ocupa la fecha con contratado 0')
    }
    let cargo: bigint | null = null
    if (status === 'CANCELLED') {
      cargo = e.cargoCancelacion ?? 0n
      if (cargo > contratado) {
        cargo = contratado
        aviso(
          'eventos',
          e.fila,
          e.clave,
          'CARGO_TOPADO',
          'cargo de cancelación topado al contratado',
        )
      }
    }
    eventos.push({
      clave: e.clave,
      hash,
      cliente,
      venueName: salon.name,
      periodo,
      lineas,
      data: {
        venueId: salon.id,
        sellerId: vendedor.id,
        commissionRateBps: vendedor.defaultCommissionBps,
        status,
        eventDate: e.fecha,
        ...times,
        timeZone: tz,
        attendees: e.asistentes,
        type: e.tipo,
        notes: notas,
        holdExpiresAt:
          status === 'HOLD' ? new Date(ctx.ahora.getTime() + ctx.holdHours * 3_600_000) : null,
        completedAt:
          status === 'COMPLETED' && periodo
            ? new Date(Math.min(periodo.end.getTime(), ctx.ahora.getTime()))
            : null,
        cancelledAt: status === 'CANCELLED' ? ctx.ahora : null,
        cancelReason:
          status === 'CANCELLED'
            ? (e.motivoCancelacion ?? 'Cancelado en el sistema anterior')
            : null,
        cancellationChargeAmount: cargo,
        createdAt: instante(e.creado),
      },
    })
  }

  // Etapa de cada cliente nuevo según sus eventos nuevos.
  const estadosDe = new Map<string, string[]>()
  for (const e of eventos)
    if ('nuevo' in e.cliente)
      estadosDe.set(e.cliente.nuevo, [...(estadosDe.get(e.cliente.nuevo) ?? []), e.data.status])
  for (const c of clientes) c.data.pipelineStage = etapaCliente(estadosDe.get(c.clave) ?? [])

  // ---- Abonos (§4.5) y gastos (§4.6) ----
  const nuevos = new Map(eventos.map((e) => [e.clave, e]))
  const refEvento = (
    clave: string,
  ): { ref: Ref; venueId: string; status: string; sellerId: string } | null => {
    const n = nuevos.get(clave)
    if (n)
      return {
        ref: { nuevo: clave },
        venueId: n.data.venueId,
        status: n.data.status,
        sellerId: n.data.sellerId,
      }
    const prev = ctx.previos.get(`event|${clave}`)
    const info = prev ? ctx.eventosPrevios.get(prev.targetId) : undefined
    return prev && info ? { ref: { existente: prev.targetId }, ...info } : null
  }
  const omitidos = { abonos: 0n, gastos: 0n }
  const abonos: AbonoNuevo[] = []
  for (const a of datos.abonos) {
    const hash = huella(a)
    if (!nueva('payment', 'abonos', a.fila, a.clave, hash)) continue
    if (a.estado === 'rechazado' || a.estado === 'anulado') {
      omitidos.abonos += a.importe
      inc.push({
        nivel: 'omitida',
        archivo: 'abonos',
        fila: a.fila,
        clave: a.clave,
        codigo: 'OMITIDO',
        motivo: `abono ${a.estado}`,
      })
      continue
    }
    const ev = refEvento(a.evento)
    if (!ev) {
      rechazo('abonos', a.fila, a.clave, 'CASCADA', 'su evento no entró')
      continue
    }
    if (a.fecha.date > ctx.hoy) {
      rechazo('abonos', a.fila, a.clave, 'FECHA_FUTURA', 'fecha posterior a hoy')
      continue
    }
    // Un cotizado con dinero aceptado ya pasó a activo (§4.3); lo que sigue en borrador o cotizado no admite abonos.
    if (ev.status === 'DRAFT' || ev.status === 'QUOTED') {
      rechazo(
        'abonos',
        a.fila,
        a.clave,
        'ESTADO_EVENTO',
        'su evento quedó cotizado; no admite abonos',
      )
      continue
    }
    abonos.push({
      clave: a.clave,
      hash,
      evento: ev.ref,
      data: {
        amount: a.importe,
        method: a.metodo,
        paidAt: hasta(a.fecha),
        reference: a.referencia,
        note: a.nota,
        status: a.estado === 'por_revisar' ? 'PENDING_REVIEW' : 'POSTED',
        registeredById: ev.sellerId,
      },
    })
  }
  const gastos: GastoNuevo[] = []
  for (const g of datos.gastos) {
    const hash = huella(g)
    if (!nueva('expense', 'gastos', g.fila, g.clave, hash)) continue
    if (g.estado === 'anulado') {
      omitidos.gastos += g.importe
      inc.push({
        nivel: 'omitida',
        archivo: 'gastos',
        fila: g.fila,
        clave: g.clave,
        codigo: 'OMITIDO',
        motivo: 'gasto anulado',
      })
      continue
    }
    if (g.fecha.date > ctx.hoy) {
      rechazo('gastos', g.fila, g.clave, 'FECHA_FUTURA', 'fecha posterior a hoy')
      continue
    }
    let evento: Ref | null = null
    let venueId: string | null = null
    if (g.evento !== null) {
      const ev = refEvento(g.evento)
      if (!ev) {
        rechazo('gastos', g.fila, g.clave, 'CASCADA', 'su evento no entró')
        continue
      }
      venueId = ev.venueId
      if (ev.status === 'DRAFT' || ev.status === 'QUOTED')
        aviso(
          'gastos',
          g.fila,
          g.clave,
          'SIN_EVENTO',
          'su evento quedó cotizado; se registra sin evento',
        )
      else evento = ev.ref
    } else {
      const nombre = traducirValor(mapa.salones, g.salon)
      if (nombre === null && g.salon !== '') {
        rechazo('gastos', g.fila, g.clave, 'VALOR_NO_MAPEADO', `valor no mapeado: salon=${g.salon}`)
        continue
      }
      venueId = nombre ? (ctx.salones.get(nombre)?.id ?? null) : null
    }
    gastos.push({
      clave: g.clave,
      hash,
      evento,
      data: {
        amount: g.importe,
        category: g.categoria,
        method: g.metodo,
        spentAt: hasta(g.fecha),
        venueId,
        concept: g.concepto,
        supplierName: g.proveedor,
        note: g.nota,
        byId: porDefecto.id,
      },
    })
  }

  return { clientes, eventos, abonos, gastos, aliasPrevios, incidencias: inc, omitidos, ya }
}
