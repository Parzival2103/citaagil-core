import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { voidExpenseSchema, type VoidExpenseInput } from '@/modules/expenses/schemas'
import { expensesService } from '@/modules/expenses/service'
import { parseInput } from '@/modules/scheduling/schemas'

export async function voidExpense(
  ctx: Ctx,
  expenseId: string,
  raw: VoidExpenseInput,
): Promise<{ expenseId: string; voidId: string }> {
  const input = parseInput(voidExpenseSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const byId = ctx.actor.id

  const head = await prisma.expense.findUnique({
    where: { id: expenseId },
    select: { venueId: true, eventId: true },
  })
  if (!head) throw new NotFoundError('Gasto')
  if (head.eventId !== null) {
    throw new ValidationError('El gasto de un evento se anula desde el evento', 'eventId')
  }

  if (head.venueId === null) {
    authorize(ctx, 'expense.general')
  } else {
    authorize(ctx, 'expense.venue', head.venueId)
  }

  return withTx(async (tx) => {
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'expense.void',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { expenseId, reason: input.reason },
      },
      async () => {
        const { voidId } = await expensesService.void(tx, {
          expenseId,
          reason: input.reason,
          byId,
        })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'expense.void',
          entity: 'Expense',
          entityId: expenseId,
          after: { voidId, status: 'VOIDED' },
          reason: input.reason,
        })
        return { expenseId, voidId }
      },
    )
    return data
  })
}
