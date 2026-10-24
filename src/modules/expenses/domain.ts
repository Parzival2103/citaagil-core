import type { EventStatus } from '@/generated/prisma/enums'

const REGISTERABLE: ReadonlySet<EventStatus> = new Set([
  'HOLD',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
])

export function canRegisterEventExpense(status: EventStatus): boolean {
  return REGISTERABLE.has(status)
}
