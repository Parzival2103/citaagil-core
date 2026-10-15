import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { periodFor, slotTimesFor } from '@/modules/scheduling/period'
import { adminBlockSchema, parseInput, type AdminBlockInput } from '@/modules/scheduling/schemas'
import { schedulingService } from '@/modules/scheduling/service'

/** P/A bloquean una fecha (o un horario en salones TIME_RANGE). Solo depende de la exclusión (§5.4). */
export async function adminBlock(ctx: Ctx, raw: AdminBlockInput): Promise<{ occupancyId: string }> {
  authorize(ctx, 'venue.block')
  const input = parseInput(adminBlockSchema, raw)
  authorize(ctx, 'venue.block', input.venueId)
  return withTx(async (tx) => {
    const venue = await tx.venue.findUnique({ where: { id: input.venueId } })
    if (!venue || venue.archivedAt) throw new NotFoundError('Salón')
    const company = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
    const times = slotTimesFor(venue.occupancyMode, input)
    // El bloqueo cubre exactamente lo pedido: el montaje y la limpieza son de los eventos.
    const period = periodFor(
      { occupancyMode: venue.occupancyMode, bufferBeforeMin: 0, bufferAfterMin: 0 },
      { date: input.date, ...times, timeZone: company.timeZone },
    )
    const occupancyId = await schedulingService.insertAdminBlock(tx, {
      venueId: venue.id,
      period,
      reason: input.reason,
      createdById: actorId(ctx),
      label: { venueName: venue.name, date: input.date },
    })
    // D-23: si el primer uso real de ocupación es un bloqueo, también congela la zona.
    await tx.company.updateMany({
      where: { id: 1, timeZoneLockedAt: null },
      data: { timeZoneLockedAt: new Date() },
    })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'venue.block',
      entity: 'Occupancy',
      entityId: occupancyId,
      after: {
        venueId: venue.id,
        date: input.date,
        ...times,
        start: period.start,
        end: period.end,
      },
      reason: input.reason,
    })
    return { occupancyId }
  })
}

export async function removeAdminBlock(ctx: Ctx, occupancyId: string): Promise<void> {
  authorize(ctx, 'venue.block')
  await withTx(async (tx) => {
    const block = await schedulingService.lockAdminBlock(tx, occupancyId)
    if (!block) throw new NotFoundError('Bloqueo')
    authorize(ctx, 'venue.block', block.venueId)
    await schedulingService.deleteAdminBlock(tx, occupancyId)
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'venue.unblock',
      entity: 'Occupancy',
      entityId: occupancyId,
      before: block,
    })
  })
}
