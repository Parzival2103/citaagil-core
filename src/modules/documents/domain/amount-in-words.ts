import { assertSafeInteger, type Cents } from '@/lib/money'

const UNITS = [
  '',
  'UN',
  'DOS',
  'TRES',
  'CUATRO',
  'CINCO',
  'SEIS',
  'SIETE',
  'OCHO',
  'NUEVE',
  'DIEZ',
  'ONCE',
  'DOCE',
  'TRECE',
  'CATORCE',
  'QUINCE',
  'DIECISÉIS',
  'DIECISIETE',
  'DIECIOCHO',
  'DIECINUEVE',
  'VEINTE',
  'VEINTIÚN',
  'VEINTIDÓS',
  'VEINTITRÉS',
  'VEINTICUATRO',
  'VEINTICINCO',
  'VEINTISÉIS',
  'VEINTISIETE',
  'VEINTIOCHO',
  'VEINTINUEVE',
] as const
const TENS = [
  '',
  '',
  '',
  'TREINTA',
  'CUARENTA',
  'CINCUENTA',
  'SESENTA',
  'SETENTA',
  'OCHENTA',
  'NOVENTA',
] as const
const HUNDREDS = [
  '',
  'CIENTO',
  'DOSCIENTOS',
  'TRESCIENTOS',
  'CUATROCIENTOS',
  'QUINIENTOS',
  'SEISCIENTOS',
  'SETECIENTOS',
  'OCHOCIENTOS',
  'NOVECIENTOS',
] as const

function below1000(n: number): string {
  if (n === 0) return ''
  if (n === 100) return 'CIEN'
  const parts: string[] = []
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  if (hundreds > 0) parts.push(HUNDREDS[hundreds] ?? '')
  if (rest > 0 && rest < 30) parts.push(UNITS[rest] ?? '')
  if (rest >= 30) {
    const unit = rest % 10
    parts.push(`${TENS[Math.floor(rest / 10)] ?? ''}${unit > 0 ? ` Y ${UNITS[unit] ?? ''}` : ''}`)
  }
  return parts.join(' ')
}

function belowMillion(n: number): string {
  const thousands = Math.floor(n / 1000)
  const rest = n % 1000
  const parts: string[] = []
  if (thousands === 1) parts.push('MIL')
  if (thousands > 1) parts.push(`${below1000(thousands)} MIL`)
  if (rest > 0) parts.push(below1000(rest))
  return parts.join(' ')
}

/** Decisión 13: "CINCO MIL PESOS 00/100 M.N.". Apócope "UN"/"VEINTIÚN" como en un cheque. */
export function amountInWords(cents: Cents): string {
  if (cents < 0n) throw new Error('El importe con letra no admite negativos')
  const pesos = assertSafeInteger(cents / 100n)
  const centavos = (cents % 100n).toString().padStart(2, '0')
  if (pesos === 0) return `CERO PESOS ${centavos}/100 M.N.`
  if (pesos === 1) return `UN PESO ${centavos}/100 M.N.`
  const millions = Math.floor(pesos / 1_000_000)
  const rest = pesos % 1_000_000
  const parts: string[] = []
  if (millions === 1) parts.push('UN MILLÓN')
  if (millions > 1) parts.push(`${belowMillion(millions)} MILLONES`)
  if (rest > 0) parts.push(belowMillion(rest))
  const currency = rest === 0 ? 'DE PESOS' : 'PESOS'
  return `${parts.join(' ')} ${currency} ${centavos}/100 M.N.`
}
