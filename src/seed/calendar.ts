/**
 * Calendario relativo a la corrida y curva de densidad. Nada de fechas fijas de calendario: si el
 * historial se generara con meses fijos, caducaría en unos meses.
 *
 * El mes actual cuenta como el más reciente del historial pasado: los días posteriores a hoy no se
 * usan aquí (la capa viva los cubre con casos de uso).
 */
import { addLocalDays } from '@/lib/time'
import type { Rng } from './rng'

export type DensityBand = 'high' | 'mid' | 'low'

const HIGH_MONTHS = new Set([5, 6, 7, 8, 11, 12])
const MID_MONTHS = new Set([3, 4, 9, 10])

const BANDS: Record<DensityBand, readonly [number, number]> = {
  high: [22, 28],
  mid: [14, 18],
  low: [8, 12],
}

/** Curva fija inspirada en temporada de salones: verano y diciembre altos; enero y febrero bajos. */
export function densityForMonth(monthIndex: number): DensityBand {
  if (!Number.isInteger(monthIndex) || monthIndex < 1 || monthIndex > 12) {
    throw new Error(`Mes inválido: ${monthIndex}`)
  }
  if (HIGH_MONTHS.has(monthIndex)) return 'high'
  if (MID_MONTHS.has(monthIndex)) return 'mid'
  return 'low'
}

/** Eventos del mes según la banda; `scale` permite corridas de prueba más chicas. */
export function eventsPerMonth(band: DensityBand, rng: Rng, scale = 1): number {
  const [min, max] = BANDS[band]
  const base = rng.int(min, max)
  return Math.max(1, Math.round(base * scale))
}

const pad = (n: number) => String(n).padStart(2, '0')

function splitYearMonth(yearMonth: string): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(yearMonth)
  if (!match) throw new Error(`Año-mes inválido: ${yearMonth}`)
  const year = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12) throw new Error(`Año-mes inválido: ${yearMonth}`)
  return { year, month }
}

/**
 * Meses del historial, del más viejo al más reciente, **incluyendo** el mes de `todayLocalDate`.
 * `monthsBack` = 3 con today 2026-10-29 devuelve 2026-08, 2026-09, 2026-10.
 */
export function buildHistoryMonths(opts: {
  todayLocalDate: string
  monthsBack: number
  timeZone: string
}): { yearMonth: string; band: DensityBand }[] {
  if (!Number.isInteger(opts.monthsBack) || opts.monthsBack < 1) {
    throw new Error(`mesesBack inválido: ${opts.monthsBack}`)
  }
  // La zona la usa el llamador para calcular `todayLocalDate`; aquí solo se valida que llegue.
  if (!opts.timeZone) throw new Error('Falta la zona horaria de la empresa')
  const [year, month] = opts.todayLocalDate.split('-').map(Number) as [number, number]
  const currentIndex = year * 12 + (month - 1)
  const out: { yearMonth: string; band: DensityBand }[] = []
  for (let i = opts.monthsBack - 1; i >= 0; i -= 1) {
    const index = currentIndex - i
    const y = Math.floor(index / 12)
    const m = (index % 12) + 1
    out.push({ yearMonth: `${y}-${pad(m)}`, band: densityForMonth(m) })
  }
  return out
}

/** Día aleatorio del mes; si es el mes en curso, nunca después de hoy. */
export function pickEventDateInMonth(yearMonth: string, rng: Rng, todayLocalDate: string): string {
  const { year, month } = splitYearMonth(yearMonth)
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const currentMonth = todayLocalDate.slice(0, 7)
  const todayDay = Number(todayLocalDate.slice(8, 10))
  const maxDay = yearMonth === currentMonth ? Math.min(daysInMonth, todayDay) : daysInMonth
  return `${yearMonth}-${pad(rng.int(1, maxDay))}`
}

function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

export type PaymentPart = {
  paidAtLocal: string
  amountCents: bigint
  reference: string
}

const ROUND_UNIT = 50_00n

/**
 * 2–4 abonos que suman `totalCents`, con fechas entre la creación y el evento y montos en
 * múltiplos de $50 cuando el total lo permite. El último abono absorbe el residuo (centavos que no
 * son múltiplos de $50) para que la suma sea exacta.
 */
export function paymentSchedule(opts: {
  createdLocal: string
  eventDate: string
  totalCents: bigint
  rng: Rng
}): PaymentPart[] {
  const { createdLocal, eventDate, totalCents, rng } = opts
  if (totalCents <= 0n) throw new Error('El total a abonar debe ser mayor que cero')
  const span = dayNumber(eventDate) - dayNumber(createdLocal)
  if (span < 0)
    throw new Error(`El evento (${eventDate}) es anterior a la creación (${createdLocal})`)

  const maxParts = Math.min(4, Math.max(2, span + 1))
  const count = rng.int(2, maxParts)

  const amounts: bigint[] = []
  const units = totalCents / ROUND_UNIT
  if (units >= BigInt(count)) {
    const cuts = new Set<number>()
    while (cuts.size < count - 1) cuts.add(rng.int(1, Number(units - 1n)))
    const sorted = [...cuts].sort((a, b) => a - b)
    let previous = 0n
    for (const cut of sorted) {
      amounts.push((BigInt(cut) - previous) * ROUND_UNIT)
      previous = BigInt(cut)
    }
    amounts.push(totalCents - previous * ROUND_UNIT)
  } else {
    // Totales chicos: reparto proporcional, sin exigir múltiplos de $50.
    const weights = Array.from({ length: count }, () => rng.int(1, 10))
    const totalWeight = BigInt(weights.reduce((sum, w) => sum + w, 0))
    let remaining = totalCents
    weights.forEach((weight, index) => {
      if (index === count - 1) {
        amounts.push(remaining)
        return
      }
      const portion = (totalCents * BigInt(weight)) / totalWeight
      amounts.push(portion)
      remaining -= portion
    })
  }

  const offsets = new Set<number>()
  while (offsets.size < count) offsets.add(rng.int(0, span))
  const sortedOffsets = [...offsets].sort((a, b) => a - b)

  return amounts.map((amountCents, index) => ({
    paidAtLocal: addLocalDays(createdLocal, sortedOffsets[index]!),
    amountCents,
    reference: `SPEI ${rng.int(10_000, 99_999)}`,
  }))
}
