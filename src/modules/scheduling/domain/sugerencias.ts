import { weekdayIndex } from '@/lib/calendar-format'
import { addLocalDays, type LocalDate, startOfLocalDay } from '@/lib/time'
import { localDatesCovered } from '../period'

export type EstadoDia = 'ocupado' | 'parcial'

/**
 * Estado de cada día del rango para el calendario público (diseño §3.1).
 * FULL_DAY y SHIFTS: un día está ocupado si tiene evento en esa fecha o un bloqueo lo toca; la
 * limpieza que cruza a otro día no ocupa ese día (§8.5). TIME_RANGE: `ocupado` si los tramos
 * cubren todo el día local, `parcial` si cubren una parte.
 */
export function estadosDelDia(p: {
  modo: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  desde: LocalDate
  hasta: LocalDate
  timeZone: string
  eventos: { eventDate: LocalDate }[]
  periodos: { start: Date; end: Date; kind: 'EVENT' | 'ADMIN_BLOCK' }[]
}): Map<LocalDate, EstadoDia> {
  const m = new Map<LocalDate, EstadoDia>()
  const enRango = (d: LocalDate) => d >= p.desde && d <= p.hasta
  if (p.modo !== 'TIME_RANGE') {
    for (const e of p.eventos) if (enRango(e.eventDate)) m.set(e.eventDate, 'ocupado')
    for (const b of p.periodos.filter((x) => x.kind === 'ADMIN_BLOCK'))
      for (const d of localDatesCovered(b, p.timeZone)) if (enRango(d)) m.set(d, 'ocupado')
    return m
  }
  for (let d = p.desde; d <= p.hasta; d = addLocalDays(d, 1)) {
    const ini = startOfLocalDay(d, p.timeZone).getTime()
    const fin = startOfLocalDay(addLocalDays(d, 1), p.timeZone).getTime()
    const tramos = p.periodos
      .map((x) => [Math.max(ini, x.start.getTime()), Math.min(fin, x.end.getTime())] as const)
      .filter(([a, b]) => a < b)
      .sort((x, y) => x[0] - y[0])
    if (tramos.length === 0) continue
    // Minutos cubiertos por la unión de tramos dentro del día.
    let cubierto = 0
    let [a, b] = tramos[0]!
    for (const [x, y] of tramos.slice(1)) {
      if (x <= b) b = Math.max(b, y)
      else {
        cubierto += b - a
        ;[a, b] = [x, y]
      }
    }
    cubierto += b - a
    m.set(d, cubierto >= fin - ini ? 'ocupado' : 'parcial')
  }
  return m
}

/**
 * Fechas libres cercanas a una fecha ocupada (diseño §3.2). Recorre distancia 1, 2, …: primero
 * el día anterior y luego el posterior; nunca antes de `hoy`; solo días de `dias` (weekdayIndex).
 */
export function sugerir(p: {
  fecha: LocalDate
  hoy: LocalDate
  estados: Map<LocalDate, EstadoDia>
  dias: readonly number[]
  cantidad: number
  semanas: number
}): { estado: 'disponible' | EstadoDia; sugerencias: LocalDate[] } {
  const estado = p.estados.get(p.fecha)
  if (!estado) return { estado: 'disponible', sugerencias: [] }
  const out: LocalDate[] = []
  for (let k = 1; k <= 7 * p.semanas && out.length < p.cantidad; k += 1) {
    for (const d of [addLocalDays(p.fecha, -k), addLocalDays(p.fecha, k)]) {
      if (out.length >= p.cantidad) break
      if (d < p.hoy) continue
      if (!p.dias.includes(weekdayIndex(d))) continue
      if (p.estados.has(d)) continue
      out.push(d)
    }
  }
  return { estado, sugerencias: out }
}
