import type { EventStatus } from '@/generated/prisma/enums'
import type { Role } from '@/lib/authz'

export type NonMonetaryFields = { editable: boolean; date: boolean; type: boolean }

/**
 * §4.3 + I-02b: con ocupación viva (HOLD/CONFIRMED) la fecha y el horario solo cambian con
 * Reprogramar. En CONFIRMED, V solo cambia asistentes y notas ("comentarios").
 */
export function nonMonetaryFields(role: Role, status: EventStatus): NonMonetaryFields {
  if (status === 'DRAFT' || status === 'QUOTED') return { editable: true, date: true, type: true }
  if (status === 'HOLD') return { editable: true, date: false, type: true }
  if (status === 'CONFIRMED') return { editable: true, date: false, type: role !== 'SELLER' }
  return { editable: false, date: false, type: false }
}
