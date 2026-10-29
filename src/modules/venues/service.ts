import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Tx } from '@/lib/db'
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors'
import { MAX_ABS_CENTS } from '@/lib/money'
import { currentPlan, venueCapMessage } from '@/lib/plan'
import { audit } from '@/modules/audit/service'
import { lockVenue } from './lock'
import { venueSchema, type VenueInput } from './schemas'

function parse(raw: VenueInput) {
  const r = venueSchema.safeParse(raw)
  if (!r.success)
    throw new ValidationError(
      r.error.issues[0]?.message ?? 'Datos inválidos',
      String(r.error.issues[0]?.path[0] ?? ''),
    )
  return r.data
}

type DepositType = 'PERCENT' | 'FIXED' | null

/** El alta trata un lado ausente como null. La edición ya resolvió undefined contra la fila. */
function assertDeposit(type: DepositType, value: bigint | null): void {
  if (type === null && value === null) return
  if (type === null || value === null) {
    throw new ValidationError('Indica tipo e importe del anticipo, o ninguno', 'depositRuleValue')
  }
  if (type === 'PERCENT' && value > 10_000n) {
    throw new ValidationError('El porcentaje no puede exceder 100 %', 'depositRuleValue')
  }
  if (type === 'FIXED' && value > MAX_ABS_CENTS) {
    throw new ValidationError('Importe fuera de límite', 'depositRuleValue')
  }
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

/** I-02: un HOLD/CONFIRMED ocupa este salón. Se cuenta con el salón ya bloqueado. */
async function assertNoLiveReservations(tx: Tx, venueId: string, action: string): Promise<void> {
  await lockVenue(tx, venueId, 'update')
  const live = await tx.event.count({
    where: { venueId, status: { in: ['HOLD', 'CONFIRMED'] } },
  })
  if (live > 0) {
    throw new ConflictError(
      'VENUE_HAS_RESERVATIONS',
      `No puedes ${action} este salón: tiene ${live} ${
        live === 1 ? 'reserva apartada o confirmada' : 'reservas apartadas o confirmadas'
      }. Reprográmalas a otro salón o cancélalas primero.`,
    )
  }
}

export const venuesService = {
  async create(ctx: Ctx, raw: VenueInput): Promise<{ id: string }> {
    authorize(ctx, 'venue.manage')
    const input = parse(raw)
    assertDeposit(input.depositRuleType ?? null, input.depositRuleValue ?? null)
    return withTx(async (tx) => {
      // READ COMMITTED: sin este candado dos altas ven el mismo conteo y ambas pasan el tope.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'plan-cap:venue'}::text))`
      const plan = currentPlan()
      const venues = await tx.venue.count({ where: { archivedAt: null } })
      if (venues >= plan.maxVenues) throw new ValidationError(venueCapMessage(plan.maxVenues))
      const v = await tx.venue.create({ data: venueData(input) })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'venue.create',
        entity: 'Venue',
        entityId: v.id,
        after: input,
      })
      return { id: v.id }
    })
  },
  async update(ctx: Ctx, id: string, raw: VenueInput): Promise<void> {
    authorize(ctx, 'venue.manage')
    const input = parse(raw)
    await withTx(async (tx) => {
      await lockVenue(tx, id, 'update')
      const before = await tx.venue.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Salón')
      if (input.occupancyMode !== before.occupancyMode) {
        await assertNoLiveReservations(tx, id, 'cambiar el modo de ocupación de')
      }
      const depositRuleType =
        input.depositRuleType === undefined ? before.depositRuleType : input.depositRuleType
      const depositRuleValue =
        input.depositRuleValue === undefined ? before.depositRuleValue : input.depositRuleValue
      assertDeposit(depositRuleType, depositRuleValue)
      await tx.venue.update({ where: { id }, data: venueData(input) })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'venue.update',
        entity: 'Venue',
        entityId: id,
        before,
        after: input,
      })
    })
  },
  async archive(ctx: Ctx, id: string): Promise<void> {
    authorize(ctx, 'venue.manage')
    await withTx(async (tx) => {
      const v = await tx.venue.findUnique({ where: { id } })
      if (!v) throw new NotFoundError('Salón')
      await assertNoLiveReservations(tx, id, 'archivar')
      await tx.venue.update({ where: { id }, data: { archivedAt: new Date() } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'venue.archive',
        entity: 'Venue',
        entityId: id,
      })
    })
  },
}
