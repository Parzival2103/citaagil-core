import type { EventStatus } from '@/generated/prisma/enums'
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
import { lockEventInScope } from '@/modules/events/lock'
import { resolveEffectiveDate } from '@/modules/payments/domain/movements'
import { parseInput } from '@/modules/scheduling/schemas'
import { settingsQueries } from '@/modules/settings/queries'

const EXPENSE_EVENT_STATUSES: readonly EventStatus[] = [
  'HOLD',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
]

function mapSpentOnError(e: unknown): never {
  if (e instanceof AppError && e.code === 'PAID_AT_INVALID') {
    const message =
      e.message === 'Solo un administrador registra abonos con fecha anterior'
        ? 'Solo un administrador registra gastos con fecha anterior'
        : e.message
    throw new AppError(e.code, message, e.status, 'spentOn')
  }
  throw e
}

export async function registerExpense(
  ctx: Ctx,
  raw: RegisterExpenseInput,
): Promise<{ expenseId: string }> {
  const input = parseInput(registerExpenseSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const amount = parseMoney(input.amount)
  if (amount <= 0n) throw new ValidationError('El importe debe ser mayor que cero', 'amount')

  const eventId = input.eventId ?? null
  const supplierName = input.supplierName ?? null
  const note = input.note ?? null

  if (eventId !== null) {
    authorize(ctx, 'expense.venue')
    return withTx(async (tx) => {
      const locked = await lockEventInScope(tx, ctx, eventId)
      authorize(ctx, 'expense.venue', locked.venueId)
      if (!EXPENSE_EVENT_STATUSES.includes(locked.status)) {
        throw new AppError(
          'EXPENSE_NOT_ALLOWED_IN_STATE',
          'Este evento no admite gastos en su estado actual',
          409,
        )
      }
      const settings = await tx.settings.findUniqueOrThrow({
        where: { id: 1 },
        select: { enabledModules: true },
      })
      assertModule(parseEnabledModules(settings.enabledModules), 'expenses')

      const event = await tx.event.findUniqueOrThrow({
        where: { id: locked.id },
        select: { timeZone: true },
      })
      let spentAt: Date
      try {
        spentAt = resolveEffectiveDate({
          role: actor.role,
          date: input.spentOn ?? null,
          timeZone: event.timeZone,
          now: new Date(),
        })
      } catch (e) {
        mapSpentOnError(e)
      }

      const venueId = locked.venueId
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
            eventId: locked.id,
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
            eventId: locked.id,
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
              eventId: locked.id,
              concept: input.concept,
            },
          })
          return { expenseId }
        },
      )
      return data
    })
  }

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
    mapSpentOnError(e)
  }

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
