import type { CommissionEntryKind, CommissionSourceType } from '@/generated/prisma/enums'
import type { Tx } from '@/lib/db'
import type { Cents } from '@/lib/money'
import type { EntryDraft } from './domain/entries'
import { splitBalance, type CommissionSplit } from './domain/release'

/** Único escritor de `commission_entries` (I-07b la protege la base). */
export const commissionsService = {
  async consumedBase(tx: Tx, eventId: string): Promise<Cents> {
    const r = await tx.commissionEntry.aggregate({ where: { eventId }, _sum: { baseAmount: true } })
    return r._sum.baseAmount ?? 0n
  },

  /** D-36: disponible para pagar y por liberar, según el estado y la fecha de cada evento. */
  async split(tx: Tx, beneficiaryUserId: string, now: Date): Promise<CommissionSplit> {
    const sums = await tx.commissionEntry.groupBy({
      by: ['eventId'],
      where: { beneficiaryUserId },
      _sum: { amount: true },
    })
    const events = await tx.event.findMany({
      where: { id: { in: sums.flatMap((s) => (s.eventId ? [s.eventId] : [])) } },
      select: { id: true, status: true, eventDate: true, timeZone: true },
    })
    const byId = new Map(events.map((e) => [e.id, e]))
    return splitBalance(
      sums.map((s) => ({
        amount: s._sum.amount ?? 0n,
        event: s.eventId ? (byId.get(s.eventId) ?? null) : null,
      })),
      now,
    )
  },

  async insert(
    tx: Tx,
    e: EntryDraft & {
      eventId: string | null
      sourceType: CommissionSourceType
      sourceId: string
      reason?: string | null
    },
  ): Promise<{ id: string }> {
    const row = await tx.commissionEntry.create({
      data: {
        eventId: e.eventId,
        beneficiaryUserId: e.beneficiaryUserId,
        rateBps: e.rateBps,
        kind: e.kind,
        amount: e.amount,
        baseAmount: e.baseAmount,
        sourceType: e.sourceType,
        sourceId: e.sourceId,
        reason: e.reason ?? null,
      },
      select: { id: true },
    })
    return { id: row.id }
  },

  findAccrual(tx: Tx, paymentId: string) {
    return tx.commissionEntry.findFirst({
      where: { sourceType: 'PAYMENT', sourceId: paymentId, kind: 'ACCRUAL' },
    })
  },

  async refundAdjBase(tx: Tx, sourceIds: string[]): Promise<Cents> {
    if (sourceIds.length === 0) return 0n
    const r = await tx.commissionEntry.aggregate({
      where: { kind: 'REFUND_ADJ', sourceId: { in: sourceIds } },
      _sum: { baseAmount: true },
    })
    return r._sum.baseAmount ?? 0n
  },

  findBySource(
    tx: Tx,
    sourceType: CommissionSourceType,
    sourceId: string,
    kind: CommissionEntryKind,
  ) {
    return tx.commissionEntry.findFirst({ where: { sourceType, sourceId, kind } })
  },
}
