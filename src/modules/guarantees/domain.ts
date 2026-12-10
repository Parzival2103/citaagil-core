import type { EventStatus, GuaranteeStatus } from '@/generated/prisma/enums'
import { AppError, ValidationError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import { instantToLocal, localToInstant, type LocalDate } from '@/lib/time'
import type { PaymentAvailability } from '@/modules/payments/domain/movements'
import type { PaymentMethodName } from '@/modules/payments/domain/review'
import { reasonSchema } from '@/modules/scheduling/schemas'

/** Reglas 4–6 del diseño: Apartado vigente, Confirmado o Realizado. Cancelado no, para nadie. */
export function guaranteeAvailability(p: {
  status: EventStatus
  holdExpired: boolean
}): PaymentAvailability {
  const open =
    p.status === 'CONFIRMED' || p.status === 'COMPLETED' || (p.status === 'HOLD' && !p.holdExpired)
  if (open) return { allowed: true }
  return {
    allowed: false,
    code: 'GUARANTEE_NOT_ALLOWED_IN_STATE',
    message:
      p.status === 'CANCELLED'
        ? 'Un evento cancelado no admite garantía de daños.'
        : 'La garantía de daños se recibe con la fecha apartada y vigente.',
    status: 409,
  }
}

export function assertCanReceiveGuarantee(p: { status: EventStatus; holdExpired: boolean }): void {
  const a = guaranteeAvailability(p)
  if (!a.allowed) throw new AppError(a.code, a.message, a.status)
}

export type GuaranteeStateName =
  'IN_REVIEW' | 'HELD' | 'RETURNED' | 'RETAINED' | 'REJECTED' | 'VOIDED'

/** «Devuelta» y «Retenida» no se guardan: salen de la resolución vigente. */
export function guaranteeState(g: {
  status: GuaranteeStatus
  amount: Cents
  settlement: { retained: Cents } | null
}): { state: GuaranteeStateName; retained: Cents; returned: Cents } {
  const open = (state: GuaranteeStateName) => ({ state, retained: 0n, returned: 0n })
  if (g.status === 'PENDING_REVIEW') return open('IN_REVIEW')
  if (g.status === 'REJECTED') return open('REJECTED')
  if (g.status === 'VOIDED') return open('VOIDED')
  if (!g.settlement) return open('HELD')
  const { retained } = g.settlement
  return {
    state: retained > 0n ? 'RETAINED' : 'RETURNED',
    retained,
    returned: g.amount - retained,
  }
}

/** Reglas 15 y 16: retenido entre cero y el total; motivo si retiene, método si devuelve. */
export function assertSettlement(p: {
  amount: Cents
  retained: Cents
  method: PaymentMethodName | null
  reason: string | null
  eventStatus: EventStatus
}): void {
  if (p.retained < 0n || p.retained > p.amount) {
    throw new ValidationError('El importe retenido va de cero al total de la garantía', 'retained')
  }
  if (p.retained > 0n && (p.eventStatus === 'CANCELLED' || p.eventStatus === 'EXPIRED')) {
    throw new ValidationError(
      'En un evento cancelado o vencido la garantía se devuelve entera',
      'retained',
    )
  }
  if (p.retained > 0n && !reasonSchema.safeParse(p.reason ?? '').success) {
    throw new ValidationError('Escribe el motivo de la retención (3 a 500 caracteres)', 'reason')
  }
  if (p.retained < p.amount && p.method === null) {
    throw new ValidationError('Elige cómo se devuelve', 'method')
  }
}

/**
 * Fecha efectiva de la resolución: hoy o un día pasado, nunca antes de la recepción. Hoy → la hora
 * real; día pasado → 12:00 locales, y nunca antes del instante en que se recibió.
 */
export function settlementInstant(p: {
  date: LocalDate | null
  receivedAt: Date
  timeZone: string
  now: Date
}): Date {
  const today = instantToLocal(p.now, p.timeZone).date
  const date = p.date ?? today
  if (date > today) throw new ValidationError('La fecha no puede ser futura', 'settledOn')
  if (date < instantToLocal(p.receivedAt, p.timeZone).date) {
    throw new ValidationError('La fecha no puede ser anterior a la recepción', 'settledOn')
  }
  if (date === today) return p.now
  const noon = localToInstant(date, '12:00', p.timeZone)
  return noon < p.receivedAt ? p.receivedAt : noon
}
