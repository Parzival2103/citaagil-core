import type { Event } from '@/generated/prisma/client'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Tx } from '@/lib/db'
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { assertNotPastDate } from '@/lib/past-date'
import { audit } from '@/modules/audit/service'
import { nonMonetaryFields } from './domain/non-monetary'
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

export const eventsService = {
  /** D-30: evento en su estado final con sus líneas. La ocupación la escribe `scheduling` desde el caso de uso. */
  async importInTx(
    tx: Tx,
    ctx: Ctx,
    p: {
      customerId: string
      sourceKey: string
      data: {
        venueId: string
        sellerId: string
        commissionRateBps: number
        status: 'DRAFT' | 'QUOTED' | 'HOLD' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'
        eventDate: string
        startLocal: string | null
        endLocal: string | null
        endsNextDay: boolean
        timeZone: string
        attendees: number | null
        type: string | null
        notes: string | null
        holdExpiresAt: Date | null
        completedAt: Date | null
        cancelledAt: Date | null
        cancelReason: string | null
        cancellationChargeAmount: bigint | null
        createdAt: Date
      }
      lineas: {
        kind: 'BASE' | 'PACKAGE' | 'SERVICE' | 'DISCOUNT'
        description: string
        quantity: number
        unitAmount: bigint
        amount: bigint
      }[]
    },
  ): Promise<{ id: string }> {
    authorize(ctx, 'system.import')
    const ev = await tx.event.create({
      data: { ...p.data, customerId: p.customerId },
      select: { id: true },
    })
    if (p.lineas.length > 0) {
      await tx.eventLine.createMany({
        data: p.lineas.map((l) => ({ ...l, eventId: ev.id, createdAt: p.data.createdAt })),
      })
    }
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'import.event',
      entity: 'Event',
      entityId: ev.id,
      after: {
        sourceKey: p.sourceKey,
        status: p.data.status,
        eventDate: p.data.eventDate,
        venueId: p.data.venueId,
        contratado: p.lineas.reduce((s, l) => s + l.amount, 0n),
      },
    })
    return ev
  },
  /**
   * `hooks.afterUpdate` corre en la misma transacción, tras el `audit.record`: un caso de uso puede
   * encolar ahí un aviso y, si lanza, el cambio completo se revierte.
   */
  async updateNonMonetary(
    ctx: Ctx,
    id: string,
    raw: UpdateNonMonetaryInput,
    hooks: { afterUpdate?: (tx: Tx, before: Event, after: Event) => Promise<void> } = {},
  ): Promise<void> {
    authorize(ctx, 'event.write')
    const input = parseWith(updateNonMonetarySchema, raw)
    await withTx(async (tx) => {
      // §5.4 (C-1): candado antes de comprobar el estado; sin él, la fecha podía moverse debajo de
      // una ocupación recién creada.
      const locked = await lockEventInScope(tx, ctx, id)
      if (ctx.actor.kind !== 'user') throw new ForbiddenError()
      const fields = nonMonetaryFields(ctx.actor.role, locked.status)
      if (!fields.editable) {
        throw new ValidationError('El evento ya no admite cambios de datos en este estado')
      }
      const touchesDate =
        input.interestDate !== undefined ||
        input.startLocal !== undefined ||
        input.endLocal !== undefined ||
        input.endsNextDay !== undefined
      // I-02b: con ocupación viva la fecha y el horario solo cambian con Reprogramar.
      if (touchesDate && !fields.date) {
        throw new ValidationError(
          'La fecha y el horario se cambian con «Reprogramar»',
          'interestDate',
        )
      }
      if (input.type !== undefined && !fields.type) {
        throw new ForbiddenError('En un evento confirmado solo puedes cambiar asistentes y notas')
      }
      const before = await tx.event.findUniqueOrThrow({ where: { id } })
      // Hallazgo 22: solo un cambio real de fecha; guardar el formulario con la fecha que ya tenía
      // (evento pasado: asistentes, notas) no es mover el evento a un día anterior.
      if (input.interestDate !== undefined && input.interestDate !== before.eventDate) {
        assertNotPastDate(input.interestDate, before.timeZone, new Date())
      }
      const after = await tx.event.update({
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
      await hooks.afterUpdate?.(tx, before, after)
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
