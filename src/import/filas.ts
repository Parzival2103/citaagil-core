import { ValidationError } from '@/lib/errors'
import { tryNormalizeMxPhone } from '@/lib/phone-mx'
import type { ExpenseCategory, PaymentMethod } from '@/generated/prisma/enums'
import { traducirValor, type Mapa } from './mapa'
import type {
  AbonoFila,
  Archivo,
  ClienteFila,
  DatosCanonicos,
  EstadoAbono,
  EstadoEvento,
  EstadoGasto,
  EventoFila,
  FilaCruda,
  GastoFila,
  Incidencia,
  LineaFila,
  TablasCrudas,
} from './tipos'
import { leerFecha, leerHora, leerImporte, leerSiNo } from './valores'

const TIPO_LINEA = {
  base: 'BASE',
  paquete: 'PACKAGE',
  servicio: 'SERVICE',
  descuento: 'DISCOUNT',
} as const
const opc = (v: string | undefined) => (v === undefined || v === '' ? null : v)
/** Tope de las columnas `integer` de PostgreSQL (`attendees`, `quantity`). */
const MAX_INT = 2_147_483_647
const entero = (t: string) => (/^\d+$/.test(t) && Number(t) <= MAX_INT ? Number(t) : null)
/** Una clave con forma de teléfono metería datos personales en el reporte, la bitácora e `import_records` (diseño §5.5, §5.6, §6). */
const pareceTelefono = (clave: string) => /^\+?\d{10,13}$/.test(clave.replace(/[\s\-()]/g, ''))

class Rechazo extends Error {
  /** `sinClave`: la incidencia no repite la clave (p. ej. porque es un dato personal). */
  constructor(
    readonly codigo: string,
    motivo: string,
    readonly sinClave = false,
  ) {
    super(motivo)
  }
}
const noMapeado = (campo: string, v: string) =>
  new Rechazo('VALOR_NO_MAPEADO', `valor no mapeado: ${campo}=${v}`)

/** Celda vacía con valor por defecto (método = efectivo, estados = aceptado/vigente) gana al comodín (diseño §3). */
function valor<T extends string>(
  d: Record<string, T> | undefined,
  campo: string,
  celda: string,
  porDefecto?: T,
): T {
  if (celda === '' && porDefecto !== undefined) return porDefecto
  const t = traducirValor(d, celda) as T | null
  if (t === null) throw noMapeado(campo, celda)
  return t
}

/** Lee una fila con `leer`; un error de validación la rechaza con el campo y el motivo. */
function cada<T>(
  archivo: Archivo,
  filas: FilaCruda[] | undefined,
  inc: Incidencia[],
  leer: (v: Record<string, string>, fila: number) => T,
): T[] {
  const out: T[] = []
  for (const { fila, valores } of filas ?? []) {
    try {
      out.push(leer(valores, fila))
    } catch (e) {
      if (e instanceof Rechazo || e instanceof ValidationError) {
        inc.push({
          nivel: 'rechazo',
          archivo,
          fila,
          clave: e instanceof Rechazo && e.sinClave ? null : opc(valores.clave),
          codigo: e instanceof Rechazo ? e.codigo : 'DATO_INVALIDO',
          motivo: e instanceof Rechazo ? e.message : `${e.field ?? 'dato'}: ${e.message}`,
        })
      } else throw e
    }
  }
  return out
}

/** Cuenta las claves sobre las filas crudas: una fila inválida también hace repetida a su clave. */
function sinRepetidas<T extends { clave: string; fila: number }>(
  archivo: Archivo,
  filas: T[],
  inc: Incidencia[],
  crudas: FilaCruda[] | undefined,
): T[] {
  const cuenta = new Map<string, number>()
  for (const { valores } of crudas ?? []) {
    const k = valores.clave ?? ''
    if (k !== '') cuenta.set(k, (cuenta.get(k) ?? 0) + 1)
  }
  return filas.filter((r) => {
    if ((cuenta.get(r.clave) ?? 0) === 1) return true
    inc.push({
      nivel: 'rechazo',
      archivo,
      fila: r.fila,
      clave: r.clave,
      codigo: 'CLAVE_REPETIDA',
      motivo: 'clave repetida en el archivo',
    })
    return false
  })
}

export function normalizar(
  tablas: TablasCrudas,
  mapa: Mapa,
  previos: ReadonlySet<string>,
): { datos: DatosCanonicos; incidencias: Incidencia[] } {
  const inc: Incidencia[] = []
  const F = mapa.formatos
  const V = mapa.valores
  const req = (v: Record<string, string>, k: string) => {
    const x = v[k] ?? ''
    if (x === '') throw new Rechazo('DATO_INVALIDO', `${k}: obligatorio`)
    return x
  }

  let clientes = cada<ClienteFila>('clientes', tablas.clientes, inc, (v, fila) => {
    const clave = req(v, 'clave')
    if (pareceTelefono(clave))
      throw new Rechazo(
        'CLAVE_PERSONAL',
        'la clave parece un teléfono; usa un id del sistema anterior',
        true,
      )
    const crudo = v.telefono ?? ''
    const tel = crudo === '' ? null : tryNormalizeMxPhone(crudo)
    const nombre = req(v, 'nombre')
    if (nombre.length < 2) throw new Rechazo('DATO_INVALIDO', 'nombre: mínimo 2 caracteres')
    return {
      fila,
      clave,
      nombre,
      telefono: tel,
      telefonoInvalido: crudo !== '' && tel === null,
      correo: opc(v.correo),
      origen: opc(v.origen),
      notas: opc(v.notas),
      creado: opc(v.creado) ? leerFecha(v.creado!, F.fecha) : null,
    }
  })
  clientes = sinRepetidas('clientes', clientes, inc, tablas.clientes)

  let eventos = cada<EventoFila>('eventos', tablas.eventos, inc, (v, fila) => ({
    fila,
    clave: req(v, 'clave'),
    cliente: req(v, 'cliente'),
    salon: v.salon ?? '',
    vendedor: v.vendedor ?? '',
    estado: valor<EstadoEvento>(V.estadoEvento, 'estadoEvento', req(v, 'estado')),
    fecha: leerFecha(req(v, 'fecha'), F.fecha).date,
    inicio: opc(v.inicio) ? leerHora(v.inicio!) : null,
    fin: opc(v.fin) ? leerHora(v.fin!) : null,
    terminaDiaSiguiente: leerSiNo(v.termina_dia_siguiente ?? ''),
    tipo: opc(v.tipo),
    asistentes: opc(v.asistentes) ? entero(v.asistentes!) : null,
    notas: opc(v.notas),
    total: opc(v.total) ? leerImporte(v.total!, F.decimal) : null,
    creado: opc(v.creado) ? leerFecha(v.creado!, F.fecha) : null,
    motivoCancelacion: opc(v.motivo_cancelacion),
    cargoCancelacion: opc(v.cargo_cancelacion)
      ? leerImporte(v.cargo_cancelacion!, F.decimal)
      : null,
  }))
  eventos = sinRepetidas('eventos', eventos, inc, tablas.eventos)
  for (const fila of tablas.eventos ?? []) {
    const a = fila.valores.asistentes ?? ''
    if (a !== '' && entero(a) === null)
      inc.push({
        nivel: 'aviso',
        archivo: 'eventos',
        fila: fila.fila,
        clave: opc(fila.valores.clave),
        codigo: 'ASISTENTES',
        motivo: 'asistentes inválido; se descarta',
      })
  }

  const lineas = cada<LineaFila>('lineas', tablas.lineas, inc, (v, fila) => {
    const t = req(v, 'tipo').toLowerCase()
    // `Object.hasOwn`: un tipo `constructor` o `toString` no debe tomarse del prototipo.
    const tipo = Object.hasOwn(TIPO_LINEA, t) ? TIPO_LINEA[t as keyof typeof TIPO_LINEA] : null
    if (!tipo) throw new Rechazo('DATO_INVALIDO', 'tipo: base, paquete, servicio o descuento')
    const cant = opc(v.cantidad) ?? '1'
    if (!/^[1-9]\d*$/.test(cant) || Number(cant) > MAX_INT)
      throw new Rechazo('DATO_INVALIDO', `cantidad: entero de 1 a ${MAX_INT}`)
    const precio = leerImporte(req(v, 'precio_unitario'), F.decimal)
    return {
      fila,
      evento: req(v, 'evento'),
      tipo,
      descripcion: req(v, 'descripcion'),
      cantidad: Number(cant),
      precioUnitario: tipo === 'DISCOUNT' ? -precio : precio,
    }
  })

  let abonos = cada<AbonoFila>('abonos', tablas.abonos, inc, (v, fila) => {
    const importe = leerImporte(req(v, 'importe'), F.decimal)
    if (importe <= 0n) throw new Rechazo('DATO_INVALIDO', 'importe: mayor que cero')
    return {
      fila,
      clave: req(v, 'clave'),
      evento: req(v, 'evento'),
      importe,
      metodo: valor<PaymentMethod>(V.metodo, 'metodo', v.metodo ?? '', 'CASH'),
      fecha: leerFecha(req(v, 'fecha'), F.fecha),
      referencia: opc(v.referencia),
      nota: opc(v.nota),
      estado: valor<EstadoAbono>(V.estadoAbono, 'estadoAbono', v.estado ?? '', 'aceptado'),
    }
  })
  abonos = sinRepetidas('abonos', abonos, inc, tablas.abonos)

  let gastos = cada<GastoFila>('gastos', tablas.gastos, inc, (v, fila) => {
    const importe = leerImporte(req(v, 'importe'), F.decimal)
    if (importe <= 0n) throw new Rechazo('DATO_INVALIDO', 'importe: mayor que cero')
    return {
      fila,
      clave: req(v, 'clave'),
      importe,
      categoria: valor<ExpenseCategory>(V.categoria, 'categoria', req(v, 'categoria')),
      metodo: valor<PaymentMethod>(V.metodo, 'metodo', v.metodo ?? '', 'CASH'),
      fecha: leerFecha(req(v, 'fecha'), F.fecha),
      concepto: req(v, 'concepto'),
      evento: opc(v.evento),
      salon: v.salon ?? '',
      proveedor: opc(v.proveedor),
      nota: opc(v.nota),
      estado: valor<EstadoGasto>(V.estadoGasto, 'estadoGasto', v.estado ?? '', 'vigente'),
    }
  })
  gastos = sinRepetidas('gastos', gastos, inc, tablas.gastos)

  // Referencias internas y cascada (diseño §4.1). Un previo de otra corrida cuenta como existente.
  const cascada = (archivo: Archivo, fila: number, clave: string | null, motivo: string) =>
    inc.push({ nivel: 'rechazo', archivo, fila, clave, codigo: 'CASCADA', motivo })
  const cli = new Set(clientes.map((c) => c.clave))
  eventos = eventos.filter((e) => {
    if (cli.has(e.cliente) || previos.has(`customer|${e.cliente}`)) return true
    cascada('eventos', e.fila, e.clave, 'su cliente no entró')
    return false
  })
  const ev = new Set(eventos.map((e) => e.clave))
  const existeEvento = (k: string) => ev.has(k) || previos.has(`event|${k}`)
  const lineasOk = lineas.filter((l) => {
    if (ev.has(l.evento)) return true
    cascada('lineas', l.fila, null, 'su evento no entró')
    return false
  })
  abonos = abonos.filter((a) => {
    if (existeEvento(a.evento)) return true
    cascada('abonos', a.fila, a.clave, 'su evento no entró')
    return false
  })
  gastos = gastos.filter((g) => {
    if (g.evento === null || existeEvento(g.evento)) return true
    cascada('gastos', g.fila, g.clave, 'su evento no entró')
    return false
  })

  return { datos: { clientes, eventos, lineas: lineasOk, abonos, gastos }, incidencias: inc }
}
