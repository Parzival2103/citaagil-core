/**
 * Fechas de evento de los e2e, relativas a «hoy» en la zona de la empresa del e2e.
 *
 * El servidor rechaza crear, apartar o mover un evento a un día anterior a hoy, así que los
 * specs no pueden escribir fechas fijas: tarde o temprano quedarían en el pasado.
 *
 * Regla: cada uso tiene un nombre en `E2E_SLOTS` con `{ month, day }` y su fecha es el día
 * `day` del mes que cae `month` meses después del mes de hoy.
 * - `month ≥ 1` ⇒ la fecha siempre es posterior a hoy (el día 1 del mes siguiente ya lo es).
 * - `day ≤ 28` ⇒ la fecha existe en cualquier mes (nada de 30 de febrero).
 * - Se avanza por meses, no por días: los usos que un spec mira juntos en el calendario
 *   (mismo `month`) siguen en el mismo mes, y «mes siguiente» es siempre `month + 1`.
 *   Sumar días a hoy partiría esos grupos según el día del año en que se corra.
 * - Todos los specs comparten base y la única sede «Salón E2E»: cada `{ month, day }` es
 *   distinto en la tabla (lo comprueba `tests/unit/e2e-dates.test.ts`), así que dos usos no
 *   ocupan el mismo día. Un mismo nombre da la misma fecha en todos los workers. Esto importa desde que la captura rápida rechaza un día ya tomado (EVT-RN-03): dos borradores creados por la interfaz en el mismo día chocarían.
 *
 * Correspondencia con las fechas fijas anteriores (escritas en octubre de 2026): `month` es
 * el número de meses entre octubre de 2026 y el mes original (nov = 1 … mar = 5); los días
 * 29–31 de diciembre pasaron a días libres ≤ 28 del mismo mes.
 *
 * Funciones puras (sin Playwright ni código de servidor): `slotDate` recibe `today`; solo
 * `todayInE2eZone` lee el reloj. «Hoy» de la corrida sale de `E2E_TODAY` (lo fija
 * global-setup) para que todos los workers compartan el mismo día; ver `resolveE2eToday`.
 */

/** Zona por defecto de `Company.timeZone` (prisma/schema.prisma); global-setup no la cambia. */
export const E2E_TIME_ZONE = 'America/Tijuana'

export type DateSlot = { readonly month: number; readonly day: number }

export const E2E_SLOTS = {
  // +1 mes (antes noviembre de 2026)
  /** v5.5-front: `/citas?vista=dia&fecha=…`, solo una vista (no siembra ni crea nada). */
  citasVistaDia: { month: 1, day: 2 },
  /** layout-mobile: borrador «Cliente Ancho». */
  layoutAncho: { month: 1, day: 21 },

  // +2 meses (antes diciembre de 2026). quick-capture mira 15–21 en el mismo mes.
  qcBorrador: { month: 2, day: 15 },
  qcRepetido: { month: 2, day: 16 },
  qcRepetidoOtro: { month: 2, day: 17 },
  /** quick-capture: el día que ocupa el primer borrador y que la segunda captura intenta repetir. */
  qcOcupada: { month: 2, day: 14 },
  /** quick-capture: el día libre al que se corrige la captura rechazada. */
  qcOcupadaLibre: { month: 2, day: 13 },
  /** quick-capture: el día libre de la captura con teléfono repetido que antes choca con `qcOcupada`. */
  qcOcupadaRepetido: { month: 2, day: 12 },
  /**
   * quick-capture aparta aquí («Cliente Ficha»); v5.5-front mira el mes de este día. El borrador
   * «Cliente Panel» ya no comparte la fecha: el salón no admite dos reservas el mismo día.
   */
  calendarioApartado: { month: 2, day: 20 },
  qcBloqueo: { month: 2, day: 21 },
  v3aAbonos: { month: 2, day: 23 },
  v3aAnticipo: { month: 2, day: 24 },
  v3bDevolucion: { month: 2, day: 26 },
  v3bPrecio: { month: 2, day: 27 },
  v3bFichaPagos: { month: 2, day: 28 },
  /** Antes día 29: ≤ 28 y libre en el mes. */
  v4aRecibo: { month: 2, day: 18 },
  /** Antes día 30. */
  v4bContrato: { month: 2, day: 19 },
  /** Antes día 31. */
  v4bVersiones: { month: 2, day: 22 },

  // +3 meses (antes enero de 2027). v2-correcciones mira el mes de `v2Bloqueo`.
  v4bManual: { month: 3, day: 4 },
  v2DuplicadoPrimero: { month: 3, day: 10 },
  v2DuplicadoSegundo: { month: 3, day: 11 },
  v2Cancela: { month: 3, day: 20 },
  v2Bloqueo: { month: 3, day: 22 },
  v2Red: { month: 3, day: 24 },

  // +4 meses (antes febrero de 2027): borradores del Detalle en v5.5-front.
  v55Pestanas: { month: 4, day: 10 },
  v55Riel: { month: 4, day: 11 },
  /** Las dos medidas (390 y 1280 px) crean un borrador cada una: un día para cada una. */
  v55MedidasMovil: { month: 4, day: 12 },
  v55MedidasEscritorio: { month: 4, day: 13 },
  v55CancelaTab: { month: 4, day: 14 },
  v55UnaColumna: { month: 4, day: 15 },
  /** v5.5-front: el borrador «Cliente Panel» cuyo día abre el panel del calendario. */
  v55Panel: { month: 4, day: 16 },
  /** v5.5-front: borrador «Cliente Salto»; tocar su día abre la reserva (CAL-RN-04). */
  calendarioUnaReserva: { month: 4, day: 20 },
  /** pulido móvil: entrada de Pagos (apartar), Datos, Acciones y el panel de escritorio. */
  pagosEntradaAparta: { month: 6, day: 1 },
  pagosEntradaDatos: { month: 6, day: 2 },
  pagosEntradaAcciones: { month: 6, day: 3 },
  pagosEntradaEscritorio: { month: 6, day: 4 },
  /** onboarding CA-11: la primera fecha apartada de la instalación nueva. */
  onboardingCa11: { month: 4, day: 27 },

  // +5 meses (antes marzo de 2027).
  /**
   * Borradores previos a una cita (helpers.appointmentFromCustomer) y borradores sueltos de
   * dialogo-central: cada uno con su día, porque el salón E2E es único y ya no admite dos
   * reservas el mismo día (EVT-RN-03).
   */
  v5CitaUno: { month: 5, day: 1 },
  v5CitaDos: { month: 5, day: 2 },
  v5CitaTres: { month: 5, day: 3 },
  v55CitaCierre: { month: 5, day: 4 },
  v55CitaAvisos: { month: 5, day: 5 },
  dcAvisoMovil: { month: 5, day: 6 },
  dcAvisoEscritorio: { month: 5, day: 7 },
  dcLineaMovil: { month: 5, day: 8 },
  dcLineaEscritorio: { month: 5, day: 9 },
  dcCitaMovil: { month: 5, day: 10 },
  dcCitaEscritorio: { month: 5, day: 11 },
  /** quick-capture: ficha del cliente, «Guardar borrador» + cruz (el formulario queda vacío). */
  fichaCruz: { month: 5, day: 12 },
  /** quick-capture: ficha del cliente, «Guardar y continuar» abre el evento sin ventana. */
  fichaContinuar: { month: 5, day: 13 },
  /** quick-capture: «Guardar y continuar» en la hoja del calendario y volver atrás con el navegador. */
  calendarioAtras: { month: 5, day: 14 },
  v6aRevision: { month: 5, day: 20 },
  v6aRechazo: { month: 5, day: 21 },
  v6aReintento: { month: 5, day: 22 },
  v6aDobleRevision: { month: 5, day: 23 },
  v6aPdf: { month: 5, day: 24 },
  v6aImagenRota: { month: 5, day: 25 },
  /** dialogo-central: el bloqueo que se quita con la confirmación al centro. */
  dcBloqueo: { month: 5, day: 26 },

  /** v5.5-front: un mes que nunca contiene «hoy» y ningún otro uso de esta tabla. */
  mesLejano: { month: 36, day: 1 },
} as const satisfies Record<string, DateSlot>

export type SlotName = keyof typeof E2E_SLOTS

/**
 * Usos que un mismo spec mira juntos en una vista de mes: deben caer en el mismo mes.
 * (v5.5-front mira el mes de `calendarioApartado`, que ya está en el grupo de quick-capture.)
 */
export const E2E_MONTH_GROUPS = {
  quickCapture: [
    'qcBorrador',
    'qcRepetido',
    'qcRepetidoOtro',
    'calendarioApartado',
    'qcBloqueo',
    'qcOcupada',
    'qcOcupadaLibre',
    'qcOcupadaRepetido',
  ],
  v2Correcciones: ['v2DuplicadoPrimero', 'v2DuplicadoSegundo', 'v2Cancela', 'v2Bloqueo', 'v2Red'],
} as const satisfies Record<string, readonly SlotName[]>

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function parseIso(date: string): { year: number; month: number; day: number } {
  const m = ISO_RE.exec(date)
  if (!m) throw new Error(`Fecha inválida (YYYY-MM-DD): ${date}`)
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/** Primer día del mes que cae `months` meses después del mes de `date` (aritmética entera). */
function addMonthsToMonthStart(date: string, months: number): string {
  const { year, month } = parseIso(date)
  const index = year * 12 + (month - 1) + months
  return `${pad(Math.floor(index / 12), 4)}-${pad((index % 12) + 1)}-01`
}

/** Hoy (YYYY-MM-DD) en `timeZone`. Única función que lee el reloj. */
export function todayInE2eZone(now: Date = new Date(), timeZone: string = E2E_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Fecha de un slot respecto de `today` (pura). */
export function slotDate(slot: DateSlot, today: string): string {
  if (!Number.isInteger(slot.month) || slot.month < 1) {
    throw new Error(`month debe ser un entero ≥ 1: ${slot.month}`)
  }
  if (!Number.isInteger(slot.day) || slot.day < 1 || slot.day > 28) {
    throw new Error(`day debe estar entre 1 y 28: ${slot.day}`)
  }
  return `${addMonthsToMonthStart(today, slot.month).slice(0, 8)}${pad(slot.day)}`
}

/** `true` si `value` es una fecha `YYYY-MM-DD` que existe en el calendario. */
function isIsoDate(value: string): boolean {
  const m = ISO_RE.exec(value)
  if (!m) return false
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (month < 1 || month > 12 || day < 1) return false
  // Último día del mes: el día 0 del mes siguiente (UTC, sin zona local).
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/**
 * «Hoy» de la corrida (pura salvo por `now`): `envValue` (el `E2E_TODAY` que fija
 * global-setup) si es una fecha ISO válida; si no, hoy en la zona de la empresa del e2e.
 */
export function resolveE2eToday(envValue: string | undefined, now: Date = new Date()): string {
  if (envValue !== undefined && isIsoDate(envValue)) return envValue
  return todayInE2eZone(now)
}

/**
 * Hoy, leído una vez al cargar el módulo. global-setup fija `E2E_TODAY` en el proceso
 * principal y los workers lo heredan, así que todos (también los que Playwright reinicia
 * tras un fallo) usan el mismo día aunque la corrida cruce la medianoche.
 */
const TODAY_AT_LOAD = resolveE2eToday(process.env.E2E_TODAY)

/** Fecha del uso `name`; sin `today` toma hoy en la zona de la empresa del e2e. */
export function e2eDate(name: SlotName, today: string = TODAY_AT_LOAD): string {
  return slotDate(E2E_SLOTS[name], today)
}

/** `YYYY-MM-01` del mes de `date` (el valor de `mes=` en el calendario). */
export function monthStart(date: string): string {
  return addMonthsToMonthStart(date, 0)
}

/** `YYYY-MM-01` del mes siguiente al de `date`. */
export function nextMonthStart(date: string): string {
  return addMonthsToMonthStart(date, 1)
}

/**
 * Inicio de la etiqueta de la celda del calendario: «20 de diciembre» (sin año), como
 * `${día} de ${mes}` en `src/app/(app)/calendario/page.tsx`. Intl en UTC sobre la fecha ISO.
 */
export function longDayLabel(date: string): string {
  parseIso(date)
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))
}
