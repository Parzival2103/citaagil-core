import { authorize, can, inScope, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import type { CommissionEntryKind, CommissionSourceType } from '@/generated/prisma/enums'
import { isOverBase } from './domain/entries'
import {
  releaseState,
  splitBalance,
  type CommissionSplit,
  type ReleaseState,
} from './domain/release'
import { commissionsService } from './service'

function eventScope(ctx: Ctx, venueId?: string) {
  const scope = scopeFilter(ctx)
  if (!venueId) return scope
  if (ctx.venueIds === 'ALL') return { venueId }
  return { venueId: { in: ctx.venueIds.filter((id) => id === venueId) } }
}

export type CommissionEntryRow = {
  id: string
  kind: CommissionEntryKind
  sourceType: CommissionSourceType
  amount: Cents
  createdAt: Date
  eventId: string | null
  eventDate: string | null
  eventLabel: string | null
  venueName: string | null
  /** D-36; `null` en pagos de comisión y sus anulaciones. */
  release: ReleaseState | null
}

export type CommissionPaymentRow = {
  id: string
  amount: Cents
  method: string
  paidAt: Date
  status: string
  note: string | null
}

export const commissionsQueries = {
  /** §5.6 `comisionSobreBase` para P/A: base ya comisionada contra el contratado vigente. */
  /** Eventos en alcance cuyo contratado vigente quedó por debajo de la base ya comisionada. */
  async countOverBaseEvents(ctx: Ctx, venueId?: string): Promise<number> {
    authorize(ctx, 'commission.manage')
    const events = await prisma.event.findMany({
      where: eventScope(ctx, venueId),
      select: {
        id: true,
        lines: { where: { removedAt: null }, select: { amount: true } },
      },
    })
    if (events.length === 0) return 0
    const sums = await prisma.commissionEntry.groupBy({
      by: ['eventId'],
      where: { eventId: { in: events.map((e) => e.id) } },
      _sum: { baseAmount: true },
    })
    const consumedByEvent = new Map(sums.map((s) => [s.eventId, s._sum.baseAmount ?? 0n] as const))
    let count = 0
    for (const event of events) {
      const contracted = event.lines.reduce((sum, line) => sum + line.amount, 0n)
      const consumed = consumedByEvent.get(event.id) ?? 0n
      if (isOverBase(contracted, consumed)) count++
    }
    return count
  },

  async forEvent(ctx: Ctx, eventId: string): Promise<{ consumedBase: Cents; overBase: boolean }> {
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { venueId: true, lines: { where: { removedAt: null }, select: { amount: true } } },
    })
    if (!event) throw new NotFoundError('Evento')
    authorize(ctx, 'commission.manage')
    if (!inScope(ctx, event.venueId))
      throw new ForbiddenError('Este salón está fuera de tu alcance')
    const sum = await prisma.commissionEntry.aggregate({
      where: { eventId },
      _sum: { baseAmount: true },
    })
    const consumedBase = sum._sum.baseAmount ?? 0n
    const contracted = event.lines.reduce((s, l) => s + l.amount, 0n)
    return { consumedBase, overBase: isOverBase(contracted, consumedBase) }
  },

  async balances(ctx: Ctx): Promise<({ userId: string; name: string } & CommissionSplit)[]> {
    authorize(ctx, 'commission.pay')
    const grouped = await prisma.commissionEntry.groupBy({
      by: ['beneficiaryUserId'],
    })
    if (grouped.length === 0) return []
    const users = await prisma.user.findMany({
      where: {
        id: { in: grouped.map((g) => g.beneficiaryUserId) },
        archivedAt: null,
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
    const now = new Date()
    // Una tras otra: la transacción usa una sola conexión.
    return withTx(async (tx) => {
      const rows: ({ userId: string; name: string } & CommissionSplit)[] = []
      for (const u of users) {
        rows.push({
          userId: u.id,
          name: u.name,
          ...(await commissionsService.split(tx, u.id, now)),
        })
      }
      return rows
    })
  },

  async generated(
    ctx: Ctx,
    range: { from: Date; to: Date },
  ): Promise<{ userId: string; name: string; amount: Cents }[]> {
    authorize(ctx, 'commission.manage')
    const scope = scopeFilter(ctx)
    const rows = await prisma.commissionEntry.findMany({
      where: {
        eventId: { not: null },
        kind: { not: 'PAYOUT' },
        createdAt: { gte: range.from, lt: range.to },
        event: scope,
      },
      select: { beneficiaryUserId: true, amount: true, event: { select: { status: true } } },
    })
    const sumByUser = new Map<string, Cents>()
    for (const row of rows) {
      // D-36: un cancelado no suma; la persona sigue listada para poder ver el detalle.
      const amount = row.event?.status === 'CANCELLED' ? 0n : row.amount
      sumByUser.set(row.beneficiaryUserId, (sumByUser.get(row.beneficiaryUserId) ?? 0n) + amount)
    }
    if (sumByUser.size === 0) return []
    const users = await prisma.user.findMany({
      where: { id: { in: [...sumByUser.keys()] }, archivedAt: null },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
    return users.map((u) => ({
      userId: u.id,
      name: u.name,
      amount: sumByUser.get(u.id) ?? 0n,
    }))
  },

  async own(ctx: Ctx): Promise<
    CommissionSplit & {
      entries: CommissionEntryRow[]
      payments: CommissionPaymentRow[]
    }
  > {
    authorize(ctx, 'commission.read.own')
    if (ctx.actor.kind !== 'user') throw new ForbiddenError()
    const userId = ctx.actor.id
    const now = new Date()
    const [entries, payments, split] = await Promise.all([
      loadEntryRows({ beneficiaryUserId: userId }, now),
      loadPayments(userId),
      withTx((tx) => commissionsService.split(tx, userId, now)),
    ])
    return { ...split, entries, payments }
  },

  async entriesForBeneficiary(
    ctx: Ctx,
    userId: string,
    venueIds: string[],
  ): Promise<
    CommissionSplit & { entries: CommissionEntryRow[]; payments: CommissionPaymentRow[] }
  > {
    if (can(ctx, 'commission.pay')) {
      authorize(ctx, 'commission.pay')
    } else {
      authorize(ctx, 'commission.manage')
    }
    const user = await prisma.user.findFirst({
      where: { id: userId, archivedAt: null },
      select: { id: true },
    })
    if (!user) throw new NotFoundError('Usuario')

    const canPay = can(ctx, 'commission.pay')
    const eventFilter = entryEventFilter(ctx, venueIds)
    const now = new Date()
    const [entries, payments, split] = await Promise.all([
      loadEntryRows({ beneficiaryUserId: userId, ...eventFilter }, now),
      canPay ? loadPayments(userId) : Promise.resolve([]),
      // El Administrador no ve el saldo global del vendedor.
      canPay
        ? withTx((tx) => commissionsService.split(tx, userId, now))
        : Promise.resolve(splitBalance([], now)),
    ])
    return { ...split, entries, payments }
  },
}

function entryEventFilter(ctx: Ctx, venueIds: string[]): { OR: object[] } | Record<string, never> {
  const venueIn = venueIds.length > 0 ? { venueId: { in: venueIds } } : {}
  if (can(ctx, 'commission.pay')) {
    if (venueIds.length === 0) return {}
    return {
      OR: [{ eventId: null }, { event: venueIn }],
    }
  }
  const scope = scopeFilter(ctx)
  return {
    OR: [{ event: { ...scope, ...venueIn } }],
  }
}

async function loadEntryRows(where: object, now: Date): Promise<CommissionEntryRow[]> {
  const rows = await prisma.commissionEntry.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }],
    select: {
      id: true,
      kind: true,
      sourceType: true,
      amount: true,
      createdAt: true,
      eventId: true,
      event: {
        select: {
          status: true,
          eventDate: true,
          timeZone: true,
          venue: { select: { name: true } },
          customer: { select: { name: true } },
        },
      },
    },
  })
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    sourceType: r.sourceType,
    amount: r.amount,
    createdAt: r.createdAt,
    eventId: r.eventId,
    eventDate: r.event?.eventDate ?? null,
    eventLabel: r.event?.customer.name ?? null,
    venueName: r.event?.venue.name ?? null,
    release: r.event ? releaseState(r.event, now) : null,
  }))
}

async function loadPayments(beneficiaryUserId: string): Promise<CommissionPaymentRow[]> {
  const rows = await prisma.commissionPayment.findMany({
    where: { beneficiaryUserId },
    orderBy: { paidAt: 'desc' },
    select: {
      id: true,
      amount: true,
      method: true,
      paidAt: true,
      status: true,
      note: true,
    },
  })
  return rows.map((r) => ({
    id: r.id,
    amount: r.amount,
    method: r.method,
    paidAt: r.paidAt,
    status: r.status,
    note: r.note,
  }))
}
