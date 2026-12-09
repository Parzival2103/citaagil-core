import type { EventStatus } from '@/generated/prisma/enums'
import { ValidationError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'

/** D-36: la comisión se anota al cobrar y se paga desde el día del evento. */
export type ReleaseState = 'RELEASED' | 'PENDING' | 'CANCELLED'

export type ReleaseEvent = { status: EventStatus; eventDate: LocalDate; timeZone: string }

export function releaseState(event: ReleaseEvent, now: Date): ReleaseState {
  if (event.status === 'CANCELLED') return 'CANCELLED'
  const settled = event.status === 'CONFIRMED' || event.status === 'COMPLETED'
  const arrived = event.eventDate <= instantToLocal(now, event.timeZone).date
  return settled && arrived ? 'RELEASED' : 'PENDING'
}

/** Lo que se sume a un cancelado nunca se podría pagar, así que solo se admite restar. */
export function assertAdjustable(status: EventStatus, amount: Cents): void {
  if (status === 'CANCELLED' && amount > 0n) {
    throw new ValidationError(
      'El evento está cancelado y su comisión no se paga: aquí solo se puede restar',
      'amount',
    )
  }
}

export type CommissionSplit = { available: Cents; pending: Cents }

/** `event: null` son los pagos de comisión y sus anulaciones: siempre cuentan en disponible. */
export function splitBalance(
  rows: readonly { amount: Cents; event: ReleaseEvent | null }[],
  now: Date,
): CommissionSplit {
  let available = 0n
  let pending = 0n
  for (const row of rows) {
    const state = row.event ? releaseState(row.event, now) : 'RELEASED'
    if (state === 'RELEASED') available += row.amount
    else if (state === 'PENDING') pending += row.amount
  }
  return { available, pending }
}
