import type { Appointment } from '@/generated/prisma/client'
import type { Ctx } from '@/lib/authz'
import { formatLongDate } from '@/lib/calendar-format'
import type { Tx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { instantToLocal } from '@/lib/time'
import { sellerSharesScope } from '@/modules/appointments/access'
import { findOverlap } from '@/modules/appointments/domain/overlap'
import { appointmentsService } from '@/modules/appointments/service'

/** P/A asignan a un usuario activo que atiende el salón (o comparte alcance si no hay salón). */
export async function assertEligibleSeller(
  tx: Tx,
  ctx: Ctx,
  sellerId: string,
  venueId: string | null,
): Promise<void> {
  const seller = await tx.user.findUnique({
    where: { id: sellerId },
    select: { archivedAt: true, role: true, venueAssignments: { select: { venueId: true } } },
  })
  if (!seller || seller.archivedAt) throw new NotFoundError('Vendedor')
  if (venueId) {
    if (seller.role !== 'OWNER' && !seller.venueAssignments.some((a) => a.venueId === venueId)) {
      throw new ValidationError('Ese vendedor no atiende este salón', 'sellerId')
    }
    return
  }
  if (!(await sellerSharesScope(tx, ctx, sellerId))) {
    throw new ForbiddenError('Ese vendedor está fuera de tu alcance')
  }
}

/** D-07: la primera cita programada del vendedor que se encima con `slot`, o `null`. */
export async function overlapFor(
  tx: Tx,
  slot: { id?: string; sellerId: string; startsAt: Date; durationMin: number },
): Promise<Appointment | null> {
  const others = await appointmentsService.sellerSchedule(tx, slot.sellerId, slot)
  return findOverlap(slot, others)
}

export function overlapError(hit: Pick<Appointment, 'startsAt' | 'timeZone'>): ConflictError {
  const local = instantToLocal(hit.startsAt, hit.timeZone)
  return new ConflictError(
    'APPOINTMENT_OVERLAP',
    `Se encima con otra cita del mismo vendedor el ${formatLongDate(local.date)} a las ${local.time}.`,
  )
}
