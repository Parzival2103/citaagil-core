import { ValidationError } from './errors'

export type Cents = bigint
export type Bps = number
export const MAX_ABS_CENTS: Cents = 10n ** 13n // 100 000 000 000.00

export function assertBps(n: number): Bps {
  if (!Number.isInteger(n) || n < 0 || n > 10_000)
    throw new ValidationError('Porcentaje inválido (0–10000 bps)')
  return n
}

export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) throw new ValidationError('Denominador inválido')
  const sign = numerator < 0n ? -1n : 1n
  const abs = numerator < 0n ? -numerator : numerator
  return sign * ((abs * 2n + denominator) / (2n * denominator))
}

export function applyBps(amount: Cents, bps: Bps): Cents {
  assertBps(bps)
  return roundHalfUpDiv(amount * BigInt(bps), 10_000n)
}

const MONEY_RE = /^(-)?(\d{1,3}(,\d{3})*|\d+)(\.(\d+))?$/

export function parseMoney(
  text: string,
  opts: { maxDecimals?: number; allowNegative?: boolean } = {},
): Cents {
  const maxDecimals = opts.maxDecimals ?? 2
  const trimmed = text.trim().replace(/^\$/, '')
  const m = MONEY_RE.exec(trimmed)
  if (!m) throw new ValidationError('Importe inválido', 'amount')
  const negative = m[1] === '-'
  if (negative && !opts.allowNegative)
    throw new ValidationError('El importe no puede ser negativo', 'amount')
  const intPart = (m[2] ?? '0').replace(/,/g, '')
  const decPart = m[5] ?? ''
  if (decPart.length > maxDecimals)
    throw new ValidationError(`Máximo ${maxDecimals} decimales`, 'amount')
  const cents = BigInt(intPart) * 100n + BigInt(decPart.padEnd(2, '0').slice(0, 2))
  const signed = negative ? -cents : cents
  if (signed > MAX_ABS_CENTS || signed < -MAX_ABS_CENTS)
    throw new ValidationError('Importe fuera de límite', 'amount')
  return signed
}

export function centsToJson(c: Cents): string {
  return c.toString()
}

export function centsFromJson(s: string): Cents {
  if (!/^-?\d+$/.test(s)) throw new ValidationError('Importe JSON inválido')
  const v = BigInt(s)
  if (v > MAX_ABS_CENTS || v < -MAX_ABS_CENTS) throw new ValidationError('Importe fuera de límite')
  return v
}

export function assertSafeInteger(cents: Cents): number {
  if (cents > BigInt(Number.MAX_SAFE_INTEGER) || cents < -BigInt(Number.MAX_SAFE_INTEGER))
    throw new ValidationError('Importe no representable')
  return Number(cents)
}

export function formatMoney(
  cents: Cents,
  opts: { currency?: string; locale?: string } = {},
): string {
  const negative = cents < 0n
  const abs = negative ? -cents : cents
  const whole = abs / 100n
  const frac = (abs % 100n).toString().padStart(2, '0')
  const wholeStr = new Intl.NumberFormat(opts.locale ?? 'es-MX', {
    maximumFractionDigits: 0,
  }).format(whole)
  const symbol = (opts.currency ?? 'MXN') === 'MXN' ? '$' : `${opts.currency} `
  return `${negative ? '-' : ''}${symbol}${wholeStr}.${frac}`
}
