import type { ExpenseCategory } from '@/generated/prisma/enums'
import type { Tx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import type { Cents } from '@/lib/money'

export const expensesService = {
  async register(
    tx: Tx,
    input: {
      amount: Cents
      category: ExpenseCategory
      method: 'CASH' | 'TRANSFER' | 'OTHER'
      spentAt: Date
      venueId: string | null
      eventId: string | null
      concept: string
      supplierName: string | null
      note: string | null
      byId: string
    },
  ): Promise<{ expenseId: string }> {
    const row = await tx.expense.create({
      data: {
        amount: input.amount,
        category: input.category,
        method: input.method,
        spentAt: input.spentAt,
        venueId: input.venueId,
        eventId: input.eventId,
        concept: input.concept,
        supplierName: input.supplierName,
        note: input.note,
        byId: input.byId,
      },
      select: { id: true },
    })
    return { expenseId: row.id }
  },

  async void(
    tx: Tx,
    input: { expenseId: string; reason: string; byId: string },
  ): Promise<{ voidId: string }> {
    const updated = await tx.expense.updateMany({
      where: { id: input.expenseId, status: 'POSTED' },
      data: { status: 'VOIDED' },
    })
    if (updated.count !== 1) {
      throw new ConflictError('STATE_CHANGED', 'Este gasto ya fue anulado')
    }
    const v = await tx.expenseVoid.create({
      data: { expenseId: input.expenseId, reason: input.reason, byId: input.byId },
      select: { id: true },
    })
    return { voidId: v.id }
  },
}
