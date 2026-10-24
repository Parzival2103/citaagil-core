import type { CommissionEntryKind, CommissionSourceType } from '@/generated/prisma/enums'
import type { Tx } from '@/lib/db'
import type { Cents } from '@/lib/money'
import type { EntryDraft } from './domain/entries'

/** Único escritor de `commission_entries` (I-07b la protege la base). */
export const commissionsService = {
  async consumedBase(tx: Tx, eventId: string): Promise<Cents> {
    const r = await tx.commissionEntry.aggregate({ where: { eventId }, _sum: { baseAmount: true } })
    return r._sum.baseAmount ?? 0n
  },

  async balance(tx: Tx, beneficiaryUserId: string): Promise<Cents> {
    const r = await tx.commissionEntry.aggregate({
      where: { beneficiaryUserId },
      _sum: { amount: true },
    })
    return r._sum.amount ?? 0n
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
