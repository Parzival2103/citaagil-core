import type { EventStatus } from '@/generated/prisma/enums'
import type { Role } from '@/lib/authz'

export const COMMENT_MAX_LENGTH = 2000

/**
 * D-37: comentarios posteriores solo en un evento realizado. Quién ve el detalle ya lo decide
 * `eventVisibility` (D-34); aquí se decide si hay sección y si esa persona puede escribir.
 */
export function commentAccess(
  role: Role,
  status: EventStatus,
): { visible: boolean; canWrite: boolean } {
  const visible = status === 'COMPLETED'
  return { visible, canWrite: visible && role !== 'SELLER' }
}
