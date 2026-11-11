import { ValidationError } from '@/lib/errors'

/** Mensaje único del teléfono; los esquemas de Zod lo reutilizan tal cual. */
export const PHONE_MX_MESSAGE = 'Teléfono a 10 dígitos'

/** Solo dígitos, espacios, `-`, `(`, `)`, `.` y un `+` al inicio. Con letras u otros signos no se adivina. */
const ALLOWED = /^\+?[\d\s\-().]*$/

/**
 * Teléfono de México → 10 dígitos, o `null` si no se puede. Acepta 10 dígitos, `52` + 10, `01` + 10
 * y `521` + 10 (móvil que WhatsApp ya entiende), con espacios, guiones, paréntesis, puntos y `+`
 * inicial. Rechaza `+1`, 11 dígitos y cualquier otro largo.
 */
export function tryNormalizeMxPhone(raw: string): string | null {
  const text = raw.trim()
  if (!ALLOWED.test(text)) return null
  const digits = text.replace(/\D/g, '')
  if (digits.length === 10) return digits
  if (digits.length === 12 && (digits.startsWith('52') || digits.startsWith('01'))) {
    return digits.slice(2)
  }
  if (digits.length === 13 && digits.startsWith('521')) return digits.slice(3)
  return null
}

/** Igual que `tryNormalizeMxPhone`, pero lanza el error de validación de siempre. */
export function normalizeMxPhone(raw: string): string {
  const digits = tryNormalizeMxPhone(raw)
  if (digits === null) throw new ValidationError(PHONE_MX_MESSAGE, 'phone')
  return digits
}

/** `6641234567` → `(664) 123-4567`. Lo que no sea de 10 dígitos se devuelve igual. */
export function formatMxPhone(digits: string): string {
  if (!/^\d{10}$/.test(digits)) return digits
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}

/** `true` si ambos textos son el mismo número de México (comparados por sus 10 dígitos). */
export function samePhone(a: string, b: string | null | undefined): boolean {
  if (b == null) return false
  const x = tryNormalizeMxPhone(a)
  return x !== null && x === tryNormalizeMxPhone(b)
}

/** D-30: un cliente importado puede no tener teléfono; las pantallas lo dicen con texto. */
export const NO_PHONE_LABEL = 'Sin teléfono'

export function hasPhone(p: string | null | undefined): p is string {
  return typeof p === 'string' && p.trim() !== ''
}
