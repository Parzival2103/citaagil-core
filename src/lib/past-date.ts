import { ValidationError } from './errors'
import { instantToLocal, isValidLocalDate } from './time'

/** `true` si el día local `date` es anterior a hoy en `timeZone`. Una fecha inválida no es
 * "pasado": la rechaza `isValidLocalDate` con su propio error. */
export function isPastLocalDate(date: string, timeZone: string, now: Date): boolean {
  if (!isValidLocalDate(date)) return false
  return date < instantToLocal(now, timeZone).date
}

/** Un registro manual nuevo o movido no cae en un día anterior a hoy (hoy sí). */
export function assertNotPastDate(date: string, timeZone: string, now: Date): void {
  if (!isPastLocalDate(date, timeZone, now)) return
  throw new ValidationError('Elige hoy o un día posterior', 'date')
}
