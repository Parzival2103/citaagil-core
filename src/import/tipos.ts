import type { ExpenseCategory, PaymentMethod } from '@/generated/prisma/enums'
import type { Cents } from '@/lib/money'
import type { LocalDate, LocalTime } from '@/lib/time'

export const ARCHIVOS = ['clientes', 'eventos', 'lineas', 'abonos', 'gastos'] as const
export type Archivo = (typeof ARCHIVOS)[number]

export type Incidencia = {
  nivel: 'rechazo' | 'aviso' | 'omitida'
  archivo: Archivo
  fila: number // número de línea del CSV (la de encabezados es la 1)
  clave: string | null
  codigo: string // p. ej. 'VALOR_NO_MAPEADO', 'CHOQUE', 'CASCADA'
  motivo: string // texto en español, sin datos personales
}

export type EstadoEvento = 'cotizado' | 'activo' | 'completado' | 'cancelado'
export type EstadoAbono = 'aceptado' | 'por_revisar' | 'rechazado' | 'anulado'
export type EstadoGasto = 'vigente' | 'anulado'
export type FechaHora = { date: LocalDate; time: LocalTime | null }

export type ClienteFila = {
  fila: number
  clave: string
  nombre: string
  telefono: string | null // 10 dígitos o null
  telefonoInvalido: boolean // la celda traía algo que no es un teléfono de México
  correo: string | null
  origen: string | null
  notas: string | null
  creado: FechaHora | null
}
export type EventoFila = {
  fila: number
  clave: string
  cliente: string
  salon: string
  vendedor: string // celda cruda ('' si vacía); el mapa las traduce en decidir
  estado: EstadoEvento
  fecha: LocalDate
  inicio: LocalTime | null
  fin: LocalTime | null
  terminaDiaSiguiente: boolean
  tipo: string | null
  asistentes: number | null
  notas: string | null
  total: Cents | null
  creado: FechaHora | null
  motivoCancelacion: string | null
  cargoCancelacion: Cents | null
}
export type LineaFila = {
  fila: number
  evento: string
  tipo: 'BASE' | 'PACKAGE' | 'SERVICE' | 'DISCOUNT'
  descripcion: string
  cantidad: number
  precioUnitario: Cents
}
export type AbonoFila = {
  fila: number
  clave: string
  evento: string
  importe: Cents
  metodo: PaymentMethod
  fecha: FechaHora
  referencia: string | null
  nota: string | null
  estado: EstadoAbono
}
export type GastoFila = {
  fila: number
  clave: string
  importe: Cents
  categoria: ExpenseCategory
  metodo: PaymentMethod
  fecha: FechaHora
  concepto: string
  evento: string | null
  salon: string
  proveedor: string | null
  nota: string | null
  estado: EstadoGasto
}
export type DatosCanonicos = {
  clientes: ClienteFila[]
  eventos: EventoFila[]
  lineas: LineaFila[]
  abonos: AbonoFila[]
  gastos: GastoFila[]
}
/** Fila cruda: encabezado canónico → texto recortado. */
export type FilaCruda = { fila: number; valores: Record<string, string> }
export type TablasCrudas = Partial<Record<Archivo, FilaCruda[]>>

/** Error que detiene todo (archivo ilegible, encabezado desconocido, mapa inválido). */
export class ImportFatalError extends Error {}

/** Guardias de §5.3: abortan sin cambiar nada; el CLI sale con 1. Vive aquí (sin Prisma) para que `check` no cargue la base. */
export class ImportGuardError extends Error {}
