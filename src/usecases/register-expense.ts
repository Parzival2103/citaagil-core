import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { AppError, ForbiddenError, ValidationError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { parseMoney } from '@/lib/money'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { assertModule } from '@/modules/appearance/service'
import { audit } from '@/modules/audit/service'
import { registerExpenseSchema, type RegisterExpenseInput } from '@/modules/expenses/schemas'
import { expensesService } from '@/modules/expenses/service'
import { resolveEffectiveDate } from '@/modules/payments/domain/movements'
import { parseInput } from '@/modules/scheduling/schemas'
import { settingsQueries } from '@/modules/settings/queries'

function rejectEventId(raw: unknown): void {
  if (typeof raw !== 'object' || raw === null) return
  const eventId = (raw as { eventId?: unknown }).eventId
  if (eventId !== undefined && eventId !== null && eventId !== '') {
    throw new ValidationError('El gasto de un evento se registra desde el evento', 'eventId')
  }
}

export async function registerExpense(
  ctx: Ctx,
  raw: RegisterExpenseInput,
): Promise<{ expenseId: string }> {
  rejectEventId(raw)
  const input = parseInput(registerExpenseSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const amount = parseMoney(input.amount)
  if (amount <= 0n) throw new ValidationError('El importe debe ser mayor que cero', 'amount')

  const venueId = input.venueId ?? null
  if (venueId === null) {
    authorize(ctx, 'expense.general')
    const settings = await prisma.settings.findUniqueOrThrow({
      where: { id: 1 },
      select: { enabledModules: true },
    })
    assertModule(parseEnabledModules(settings.enabledModules), 'expenses')
  } else {
    authorize(ctx, 'expense.venue', venueId)
  }

  const company = await settingsQueries.getCompany()
  let spentAt: Date
  try {
    spentAt = resolveEffectiveDate({
      role: actor.role,
      date: input.spentOn ?? null,
      timeZone: company.timeZone,
      now: new Date(),
    })
  } catch (e) {
    if (e instanceof AppError && e.code === 'PAID_AT_INVALID') {
      const message =
        e.message === 'Solo un administrador registra abonos con fecha anterior'
          ? 'Solo un administrador registra gastos con fecha anterior'
          : e.message
      throw new AppError(e.code, message, e.status, 'spentOn')
    }
    throw e
  }

  const supplierName = input.supplierName ?? null
  const note = input.note ?? null

  return withTx(async (tx) => {
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'expense.register',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: {
          amount,
          category: input.category,
          method: input.method,
          spentOn: input.spentOn ?? null,
          venueId,
          eventId: null,
          concept: input.concept,
          supplierName,
          note,
        },
      },
      async () => {
        const { expenseId } = await expensesService.register(tx, {
          amount,
          category: input.category,
          method: input.method,
          spentAt,
          venueId,
          eventId: null,
          concept: input.concept,
          supplierName,
          note,
          byId: actor.id,
        })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'expense.register',
          entity: 'Expense',
          entityId: expenseId,
          after: {
            amount,
            category: input.category,
            method: input.method,
            spentAt,
            venueId,
            concept: input.concept,
          },
        })
        return { expenseId }
      },
    )
    return data
  })
}
