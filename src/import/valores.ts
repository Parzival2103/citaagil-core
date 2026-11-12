import { ValidationError } from '@/lib/errors'
import { parseMoney, type Cents } from '@/lib/money'
import { isValidLocalDate, type LocalTime } from '@/lib/time'
import type { Mapa } from './mapa'
import type { FechaHora } from './tipos'

/** Pesos en texto → centavos (diseño §3). Nunca `number`. */
export function leerImporte(texto: string, decimal: '.' | ','): Cents {
  const t = texto.trim()
  if (t === '') throw new ValidationError('Importe vacío', 'importe')
  if (decimal === '.') return parseMoney(t) // ya rechaza `12,50`: la coma solo agrupa de a tres
  // Con coma decimal, un punto solo puede agrupar miles: `12.50` se rechaza en vez de leerse como 1250.
  // El signo se deja pasar para que parseMoney diga «no puede ser negativo».
  const s = t.replace(/^\$/, '').replace(/\s+/g, '')
  if (!/^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(s))
    throw new ValidationError('Importe inválido para el separador decimal del mapa', 'importe')
  // parseMoney entiende `1,250.50`: se quitan los puntos de miles y la coma pasa a punto.
  return parseMoney(s.replace(/\./g, '').replace(',', '.'))
}

const HORA = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/
export function leerHora(texto: string): LocalTime {
  const m = HORA.exec(texto.trim())
  if (!m) throw new ValidationError('Hora inválida (HH:mm)', 'hora')
  return `${m[1]}:${m[2]}`
}

export function leerFecha(texto: string, formato: Mapa['formatos']['fecha']): FechaHora {
  const [d = '', h, ...resto] = texto.trim().split(/\s+/)
  if (resto.length > 0) throw new ValidationError('Fecha inválida', 'fecha')
  let date: string | null = null
  if (formato === 'AAAA-MM-DD' && /^\d{4}-\d{2}-\d{2}$/.test(d)) date = d
  const p = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d)
  if (p && formato === 'DD/MM/AAAA') date = `${p[3]}-${p[2]}-${p[1]}`
  if (p && formato === 'MM/DD/AAAA') date = `${p[3]}-${p[1]}-${p[2]}`
  if (!date || !isValidLocalDate(date)) throw new ValidationError('Fecha inválida', 'fecha')
  return { date, time: h === undefined ? null : leerHora(h) }
}

export function leerSiNo(texto: string): boolean {
  const t = texto.trim().toLowerCase()
  if (t === '' || t === 'no') return false
  if (t === 'si' || t === 'sí') return true
  throw new ValidationError('Escribe si o no', 'termina_dia_siguiente')
}
