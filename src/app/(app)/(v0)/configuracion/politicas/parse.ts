import { ValidationError } from '@/lib/errors'
import { parseMoney } from '@/lib/money'

function intField(
  fd: FormData,
  name: string,
  min: number,
  max: number,
  errorField: string,
  emptyMessage: string,
): number {
  const raw = String(fd.get(name) ?? '').trim()
  if (raw === '') throw new ValidationError(emptyMessage, errorField)
  if (!/^\d+$/.test(raw)) {
    throw new ValidationError('Debe ser un número entero', errorField)
  }
  const n = Number(raw)
  if (n < min || n > max) {
    throw new ValidationError(`Debe estar entre ${min} y ${max}`, errorField)
  }
  return n
}

function percentToBps(fd: FormData, name: string, errorField: string): number {
  const raw = String(fd.get(name) ?? '').trim()
  if (raw === '') throw new ValidationError('Indica el porcentaje', errorField)
  if (!/^\d+$/.test(raw)) {
    throw new ValidationError('El porcentaje debe ser un número entero', errorField)
  }
  const pct = Number(raw)
  if (pct < 0 || pct > 100) {
    throw new ValidationError('El porcentaje debe estar entre 0 y 100', errorField)
  }
  return pct * 100
}

export function policiesFromForm(
  fd: FormData,
  showSales = true,
): {
  holdHours: number
  depositRuleType?: 'PERCENT' | 'FIXED'
  depositRuleValue?: string
  settlementDaysBefore?: number
  sellerMaxDiscountBps?: number
} {
  const holdHours = intField(
    fd,
    'holdHours',
    1,
    24 * 30,
    'holdHours',
    'Indica las horas de apartado',
  )
  if (!showSales) return { holdHours }
  const settlementDaysBefore = intField(
    fd,
    'settlementDaysBefore',
    0,
    365,
    'settlementDaysBefore',
    'Indica los días para liquidar',
  )
  const sellerMaxDiscountBps = percentToBps(fd, 'sellerDiscountPercent', 'sellerMaxDiscountBps')

  const depositRuleType = String(fd.get('depositRuleType') ?? '')
  if (depositRuleType !== 'PERCENT' && depositRuleType !== 'FIXED') {
    throw new ValidationError('Tipo de anticipo inválido', 'depositRuleValue')
  }

  let depositRuleValue: string
  if (depositRuleType === 'PERCENT') {
    const bps = percentToBps(fd, 'depositPercent', 'depositRuleValue')
    depositRuleValue = String(bps)
  } else {
    try {
      const cents = parseMoney(String(fd.get('depositAmount') ?? ''))
      depositRuleValue = cents.toString()
    } catch (e) {
      if (e instanceof ValidationError) {
        throw new ValidationError(e.message, 'depositRuleValue')
      }
      throw e
    }
  }

  return {
    holdHours,
    depositRuleType,
    depositRuleValue,
    settlementDaysBefore,
    sellerMaxDiscountBps,
  }
}
