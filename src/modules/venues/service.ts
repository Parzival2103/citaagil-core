import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { NotFoundError, ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { venueSchema, type VenueInput } from './schemas'

function parse(raw: VenueInput) {
  const r = venueSchema.safeParse(raw)
  if (!r.success) throw new ValidationError(r.error.issues[0]?.message ?? 'Datos inválidos', String(r.error.issues[0]?.path[0] ?? ''))
  return r.data
}

/** `exactOptionalPropertyTypes`: Prisma no acepta `campo?: T | undefined` explícito. */
function venueData(input: ReturnType<typeof parse>) {
  return {
    name: input.name,
    capacity: input.capacity,
    occupancyMode: input.occupancyMode,
    shifts: input.shifts,
    bufferBeforeMin: input.bufferBeforeMin,
    bufferAfterMin: input.bufferAfterMin,
    ...(input.depositRuleType !== undefined ? { depositRuleType: input.depositRuleType } : {}),
    ...(input.depositRuleValue !== undefined ? { depositRuleValue: input.depositRuleValue } : {}),
  }
}

export const venuesService = {
  async create(ctx: Ctx, raw: VenueInput): Promise<{ id: string }> {
    authorize(ctx, 'venue.manage')
    const input = parse(raw)
    return withTx(async (tx) => {
      const v = await tx.venue.create({ data: venueData(input) })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'venue.create', entity: 'Venue', entityId: v.id, after: input })
      return { id: v.id }
    })
  },
  async update(ctx: Ctx, id: string, raw: VenueInput): Promise<void> {
    authorize(ctx, 'venue.manage')
    const input = parse(raw)
    await withTx(async (tx) => {
      const before = await tx.venue.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Salón')
      await tx.venue.update({ where: { id }, data: venueData(input) })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'venue.update', entity: 'Venue', entityId: id, before, after: input })
    })
  },
  async archive(ctx: Ctx, id: string): Promise<void> {
    authorize(ctx, 'venue.manage')
    await withTx(async (tx) => {
      const v = await tx.venue.findUnique({ where: { id } })
      if (!v) throw new NotFoundError('Salón')
      await tx.venue.update({ where: { id }, data: { archivedAt: new Date() } })
      await audit.record(tx, { actorId: actorId(ctx), actorLabel: actorLabel(ctx), action: 'venue.archive', entity: 'Venue', entityId: id })
    })
  },
}
