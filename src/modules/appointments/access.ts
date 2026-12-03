import type { Prisma } from '@/generated/prisma/client'
import { authorize, inScope, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import type { DetailAccess } from '@/modules/events/visibility'

type Db = Pick<Tx, 'user'>
type Owned = { venueId: string | null; sellerId: string }

/** §4.2: una cita sin salón pertenece a los salones de su vendedor (P: todos). */
export async function sellerSharesScope(db: Db, ctx: Ctx, sellerId: string): Promise<boolean> {
  if (ctx.venueIds === 'ALL') return true
  if (ctx.venueIds.length === 0) return false
  const seller = await db.user.findUnique({
    where: { id: sellerId },
    select: { role: true, venueAssignments: { select: { venueId: true } } },
  })
  if (!seller) return false
  if (seller.role === 'OWNER') return true
  const mine = new Set(ctx.venueIds)
  return seller.venueAssignments.some((a) => mine.has(a.venueId))
}

export async function assertAppointmentScope(db: Db, ctx: Ctx, appt: Owned): Promise<void> {
  const ok = appt.venueId
    ? inScope(ctx, appt.venueId)
    : await sellerSharesScope(db, ctx, appt.sellerId)
  if (!ok) throw new ForbiddenError('Esta cita está fuera de tu alcance')
}

/** §4.3: citas propias (V+) o de otros vendedores (A+), siempre dentro del alcance. */
export async function assertAppointmentAccess(db: Db, ctx: Ctx, appt: Owned): Promise<void> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, appt.sellerId === ctx.actor.id ? 'appointment.write' : 'appointment.manage')
  await assertAppointmentScope(db, ctx, appt)
}

export function appointmentVisibility(
  ctx: Ctx,
  appt: { venueId: string | null; sellerId: string },
  inScopeOrShared: boolean,
): DetailAccess {
  if (ctx.actor.kind === 'system') return 'full'
  if (!inScopeOrShared) return 'none'
  if (ctx.actor.kind !== 'user') return 'none'
  if (ctx.actor.role !== 'SELLER') return 'full'
  return ctx.actor.id === appt.sellerId ? 'full' : 'row'
}

/** Filtro de listas: salones del actor y citas sin salón de vendedores afines (§4.2). */
export function appointmentScopeWhere(ctx: Ctx): Prisma.AppointmentWhereInput {
  if (ctx.actor.kind !== 'user') return { id: { in: [] } }
  if (ctx.venueIds === 'ALL') return {}
  const ids = ctx.venueIds
  if (ids.length === 0) return { id: { in: [] } }
  return {
    OR: [
      { venueId: { in: ids } },
      {
        venueId: null,
        seller: {
          OR: [{ role: 'OWNER' }, { venueAssignments: { some: { venueId: { in: ids } } } }],
        },
      },
    ],
  }
}
