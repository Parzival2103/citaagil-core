import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { assertModule } from '@/modules/appearance/service'
import { audit } from '@/modules/audit/service'
import { voidExpenseSchema, type VoidExpenseInput } from '@/modules/expenses/schemas'
import { expensesService } from '@/modules/expenses/service'
import { lockEventInScope } from '@/modules/events/lock'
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
    authorize(ctx, 'expense.venue')
  } else if (head.venueId === null) {
    authorize(ctx, 'expense.general')
  } else {
    authorize(ctx, 'expense.venue', head.venueId)
  }

  const settings = await prisma.settings.findUniqueOrThrow({
    where: { id: 1 },
    select: { enabledModules: true },
  })
  assertModule(parseEnabledModules(settings.enabledModules), 'expenses')

  return withTx(async (tx) => {
    if (head.eventId !== null) {
      const locked = await lockEventInScope(tx, ctx, head.eventId)
      authorize(ctx, 'expense.venue', locked.venueId)
    }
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
