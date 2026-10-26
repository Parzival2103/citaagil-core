import { AppError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import { addLocalDays, isValidLocalDate, startOfLocalDay } from '@/lib/time'

const DATE_SHAPE_RE = /^\d{4}-\d{2}-\d{2}$/
const RANGE_ERROR = 'Indica un rango de fechas válido'

function invalidRange(): never {
  throw new AppError('VALIDATION', RANGE_ERROR, 400)
}

export function csvMoney(cents: Cents): string {
  const negative = cents < 0n
  const abs = negative ? -cents : cents
  const whole = abs / 100n
  const frac = abs % 100n
  const fracStr = frac.toString().padStart(2, '0')
  const sign = negative ? '-' : ''
  return `${sign}${whole},${fracStr}`
}

const FORMULA_START = new Set(['=', '+', '-', '@', '\t', '\r'])
const MUST_QUOTE = /[;"\r\n]/
const MONEY_CELL = /^-?\d+,\d{2}$/

function csvCell(value: string): string {
  const text =
    !MONEY_CELL.test(value) && value.length > 0 && FORMULA_START.has(value[0]!)
      ? `'${value}`
      : value
  if (!MUST_QUOTE.test(text)) return text
  return `"${text.replaceAll('"', '""')}"`
}

export function csvFile(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvCell).join(';'))
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export function csvFilename(report: string, stamp: string): string {
  return `${report}-${stamp}.csv`
}

function assertValidExportDate(value: string | undefined): string {
  if (value === undefined || !DATE_SHAPE_RE.test(value)) invalidRange()
  const month = Number(value.slice(5, 7))
  if (month < 1 || month > 12) invalidRange()
  if (!isValidLocalDate(value)) invalidRange()
  return value
}

export function parseExportRange(
  from: string | undefined,
  to: string | undefined,
  timeZone: string,
): { from: Date; to: Date; mes: string } {
  const fromStr = assertValidExportDate(from)
  const toStr = assertValidExportDate(to)
  if (fromStr > toStr) invalidRange()
  return {
    from: startOfLocalDay(fromStr, timeZone),
    to: startOfLocalDay(addLocalDays(toStr, 1), timeZone),
    mes: fromStr.slice(0, 7),
  }
}
