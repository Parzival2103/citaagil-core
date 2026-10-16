import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { NotFoundError, ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import {
  changeSellerSchema,
  updateNonMonetarySchema,
  type ChangeSellerInput,
  type UpdateNonMonetaryInput,
} from './schemas'
import { lockEventInScope } from './lock'

/** Hueco 11: el vendedor se puede cambiar mientras la reserva sigue viva. */
const SELLER_CHANGE_STATUSES = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED'] as const

function parseWith<T>(
  schema: {
    safeParse: (x: unknown) => {
      success: boolean
      data?: T
      error?: { issues: { message: string; path: PropertyKey[] }[] }
    }
  },
  raw: unknown,
): T {
  const r = schema.safeParse(raw)
  if (!r.success) {
    const issue = r.error?.issues[0]
    throw new ValidationError(issue?.message ?? 'Datos inválidos', String(issue?.path[0] ?? ''))
  }
  return r.data as T
}

function assertDraftOrQuoted(status: string) {
  if (status !== 'DRAFT' && status !== 'QUOTED') {
    throw new ValidationError('El evento ya no admite cambios de datos en este estado')
  }
}

export const eventsService = {
  async updateNonMonetary(ctx: Ctx, id: string, raw: UpdateNonMonetaryInput): Promise<void> {
    authorize(ctx, 'event.write')
    const input = parseWith(updateNonMonetarySchema, raw)
    await withTx(async (tx) => {
      // §5.4 (C-1): candado antes de comprobar el estado; sin él, la fecha podía moverse debajo de
      // una ocupación recién creada.
      const locked = await lockEventInScope(tx, ctx, id)
      assertDraftOrQuoted(locked.status)
      const before = await tx.event.findUniqueOrThrow({ where: { id } })
      await tx.event.update({
        where: { id },
        data: {
          ...(input.interestDate !== undefined ? { eventDate: input.interestDate } : {}),
          ...(input.startLocal !== undefined ? { startLocal: input.startLocal } : {}),
          ...(input.endLocal !== undefined ? { endLocal: input.endLocal } : {}),
          ...(input.endsNextDay !== undefined ? { endsNextDay: input.endsNextDay } : {}),
          ...(input.attendees !== undefined ? { attendees: input.attendees } : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.updateNonMonetary',
        entity: 'Event',
        entityId: id,
        before,
        after: input,
      })
    })
  },
  async changeSeller(ctx: Ctx, id: string, raw: ChangeSellerInput): Promise<void> {
    authorize(ctx, 'event.manage')
    const input = parseWith(changeSellerSchema, raw)
    await withTx(async (tx) => {
      const locked = await lockEventInScope(tx, ctx, id)
      if (!(SELLER_CHANGE_STATUSES as readonly string[]).includes(locked.status)) {
        throw new ValidationError('El evento ya no admite cambio de vendedor en este estado')
      }
      const before = await tx.event.findUniqueOrThrow({
        where: { id },
        select: { sellerId: true },
      })
      // D-19: la tasa se copia solo al asignar otro vendedor; "cambiar" al mismo la reescribiría.
      if (input.sellerId === before.sellerId) {
        throw new ValidationError('Ese vendedor ya tiene asignado el evento', 'sellerId')
      }
      const seller = await tx.user.findUnique({
        where: { id: input.sellerId },
        include: {
          venueAssignments: { where: { venueId: locked.venueId }, select: { venueId: true } },
        },
      })
      if (!seller || seller.archivedAt) throw new NotFoundError('Vendedor')
      // D-05: el responsable tiene que poder abrir el evento (y ver sus comisiones en V3).
      if (seller.role !== 'OWNER' && seller.venueAssignments.length === 0) {
        throw new ValidationError('Ese vendedor no tiene asignado el salón del evento', 'sellerId')
      }
      await tx.event.update({
        where: { id },
        data: { sellerId: seller.id, commissionRateBps: seller.defaultCommissionBps },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.changeSeller',
        entity: 'Event',
        entityId: id,
        before: { sellerId: before.sellerId },
        after: { sellerId: seller.id },
        reason: input.reason,
      })
    })
  },
}
