import type { EventStatus } from '@/generated/prisma/enums'
import type { Role } from '@/lib/authz'
import { AppError, ForbiddenError } from '@/lib/errors'
import { formatMoney, type Cents } from '@/lib/money'
import { instantToLocal, localToInstant, type LocalDate } from '@/lib/time'

export type PaymentAvailability =
  | { allowed: true }
  | { allowed: false; code: string; message: string; status: number }

const ALLOWED: PaymentAvailability = { allowed: true }

/** §3.4 + D-15 + decisión 3 de V3. La UI usa el mensaje para explicar por qué no hay formulario. */
export function paymentAvailability(p: {
  role: Role
  status: EventStatus
  holdExpired: boolean
}): PaymentAvailability {
  switch (p.status) {
    case 'HOLD':
      if (!p.holdExpired) return ALLOWED
      return p.role === 'SELLER'
        ? {
            allowed: false,
            code: 'HOLD_EXPIRED_ADMIN_REQUIRED',
            message: 'El apartado venció. Pide a un administrador que lo extienda junto con el abono.',
            status: 409,
          }
        : {
            allowed: false,
            code: 'HOLD_EXPIRED_USE_EXTEND',
            message: 'El apartado venció. Usa «Extender apartado» con «Registrar abono ahora».',
            status: 409,
          }
    case 'CONFIRMED':
    case 'COMPLETED':
      return ALLOWED
    case 'CANCELLED':
      return p.role === 'SELLER'
        ? {
            allowed: false,
            code: 'FORBIDDEN',
            message: 'Solo un administrador cobra el cargo de un evento cancelado.',
            status: 403,
          }
        : ALLOWED
    default:
      return {
        allowed: false,
        code: 'PAYMENT_NOT_ALLOWED_IN_STATE',
        message: 'Aparta la fecha y registra el abono en el mismo paso.',
        status: 409,
      }
  }
}

export function assertCanRegisterPayment(p: {
  role: Role
  status: EventStatus
  holdExpired: boolean
  amount: Cents
  pending: Cents
}): void {
  const availability = paymentAvailability(p)
  if (!availability.allowed) {
    if (availability.code === 'FORBIDDEN') throw new ForbiddenError(availability.message)
    throw new AppError(availability.code, availability.message, availability.status)
  }
  if (p.status === 'CANCELLED' && p.amount > p.pending) {
    throw new AppError(
      'AMOUNT_EXCEEDS_PENDING',
      `El abono no puede pasar del cargo pendiente (${formatMoney(p.pending)})`,
      422,
      'amount',
    )
  }
}

/**
 * Decisión 6 de V3: V solo hoy; P/A hoy o un día pasado; nadie un día futuro. Hoy → la hora real;
 * día pasado → 12:00 locales de ese día, en la zona del evento.
 */
export function resolveEffectiveDate(p: {
  role: Role
  date: LocalDate | null
  timeZone: string
  now: Date
}): Date {
  const today = instantToLocal(p.now, p.timeZone).date
  const date = p.date ?? today
  if (date > today) {
    throw new AppError('PAID_AT_INVALID', 'La fecha efectiva no puede ser futura', 422, 'paidOn')
  }
  if (date === today) return p.now
  if (p.role === 'SELLER') {
    throw new AppError(
      'PAID_AT_INVALID',
      'Solo un administrador registra abonos con fecha anterior',
      422,
      'paidOn',
    )
  }
  return localToInstant(date, '12:00', p.timeZone)
}
