import { z } from 'zod'
import type { EventStatus } from '@/generated/prisma/enums'
import { actorId, actorLabel, authorize, can, type Ctx } from '@/lib/authz'
import { withTx, type Tx } from '@/lib/db'
import { AppError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { currentPlan } from '@/lib/plan'
import { withIdempotency } from '@/lib/idempotency'
import { applyBps, parseMoney } from '@/lib/money'
import { audit } from '@/modules/audit/service'
import { lockEventInScope, stateChanged } from '@/modules/events/lock'
import { addLineSchema, type AddLineInput } from '@/modules/events/schemas'
import { contracted } from '@/modules/payments/domain/balance'
import { lineChangePolicy } from '@/modules/payments/domain/movements'
import { paymentsService } from '@/modules/payments/service'
import { idempotencyKeySchema, parseInput, reasonSchema } from '@/modules/scheduling/schemas'
import { settingsQueries } from '@/modules/settings/queries'
import { compact, textChange, totalChange } from './event-changes'
import { notifyEventChangedInTx } from './system-notify'

type ParsedAddLine = z.output<typeof addLineSchema>

/** Permisos por tipo de línea, antes de abrir la transacción (D-20). */
function authorizeLineKind(ctx: Ctx, kind: ParsedAddLine['kind']): void {
  if (currentPlan().name === 'starter') {
    if (kind !== 'BASE') throw new ForbiddenError('Tu plan no incluye catálogo')
    authorize(ctx, 'event.write')
    return
  }
  authorize(ctx, kind === 'BASE' ? 'event.price.free' : 'event.price.catalog')
}

/**
 * Precio vigente del catálogo bajo `FOR SHARE` (I-06, D-20): un cambio de precio en curso se espera
 * y la línea toma el precio con que ese cambio quede. Orden: `events` (ya bloqueado) → catálogo.
 */
async function catalogItem(
  tx: Tx,
  kind: 'PACKAGE' | 'SERVICE',
  id: string,
): Promise<{ id: string; name: string; price: bigint }> {
  const rows =
    kind === 'PACKAGE'
      ? await tx.$queryRaw<{ id: string; name: string; price: bigint; archived_at: Date | null }[]>`
          SELECT id, name, price, archived_at FROM packages WHERE id = ${id} FOR SHARE`
      : await tx.$queryRaw<{ id: string; name: string; price: bigint; archived_at: Date | null }[]>`
          SELECT id, name, price, archived_at FROM services WHERE id = ${id} FOR SHARE`
  const row = rows[0]
  if (!row || row.archived_at) throw new NotFoundError(kind === 'PACKAGE' ? 'Paquete' : 'Servicio')
  return { id: row.id, name: row.name, price: row.price }
}

async function resolveLine(tx: Tx, input: ParsedAddLine) {
  if (input.kind === 'PACKAGE' || input.kind === 'SERVICE') {
    const item = await catalogItem(tx, input.kind, input.sourceId)
    return {
      kind: input.kind,
      description: item.name,
      quantity: input.quantity,
      unitAmount: item.price,
      amount: item.price * BigInt(input.quantity),
      sourceId: item.id,
    }
  }
  if (input.kind === 'BASE') {
    const unitAmount = parseMoney(input.unitAmount)
    return {
      kind: 'BASE' as const,
      description: input.description,
      quantity: input.quantity,
      unitAmount,
      amount: unitAmount * BigInt(input.quantity),
      sourceId: null,
    }
  }
  // El descuento se escribe en positivo; la línea se guarda en negativo (§5.6, D-20).
  if (input.amount.trim().replace(/^\$/, '').startsWith('-')) {
    throw new ValidationError('El descuento se escribe en positivo', 'amount')
  }
  const discount = parseMoney(input.amount)
  if (discount === 0n) throw new ValidationError('El descuento debe ser mayor a cero', 'amount')
  return {
    kind: 'DISCOUNT' as const,
    description: input.description,
    quantity: 1,
    unitAmount: -discount,
    amount: -discount,
    sourceId: null,
  }
}

/** `undefined` = llamada interna sin registro; cualquier otra cadena debe ser un UUID (§5.5). */
function parseLineKey(key: string | undefined): string | undefined {
  if (key === undefined) return undefined
  return parseInput(z.object({ idempotencyKey: idempotencyKeySchema }), { idempotencyKey: key })
    .idempotencyKey
}

export type LineChangeOpts = { reason?: string; idempotencyKey?: string }

/** §4.3 y D-26: quién agrega o quita líneas, y si quitar pide motivo. */
async function assertLineChange(
  tx: Tx,
  ctx: Ctx,
  locked: { id: string; status: EventStatus },
  action: 'add' | 'remove',
): Promise<{ reasonToRemove: boolean; catalogOnly: boolean }> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const policy = lineChangePolicy({
    role: ctx.actor.role,
    status: locked.status,
    collected: await paymentsService.collectedFor(tx, locked.id),
    action,
  })
  if (!policy.allowed) {
    if (policy.code === 'FORBIDDEN') throw new ForbiddenError(policy.message)
    throw new ValidationError(policy.message)
  }
  return { reasonToRemove: policy.reasonToRemove, catalogOnly: policy.catalogOnly }
}

/** El motivo que exige quitar una línea con abonos o confirmado (EVT-RN-13). */
function requireReason(opts: LineChangeOpts): string {
  const parsed = reasonSchema.safeParse(opts.reason ?? '')
  if (!parsed.success) {
    throw new AppError('LINE_CHANGE_REASON_REQUIRED', 'Escribe el motivo del cambio', 422, 'reason')
  }
  return parsed.data
}

export async function quoteEventLine(
  ctx: Ctx,
  eventId: string,
  raw: AddLineInput,
  opts: LineChangeOpts = {},
): Promise<{ lineId: string }> {
  const parsed = addLineSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new ValidationError(issue?.message ?? 'Datos inválidos', String(issue?.path[0] ?? ''))
  }
  const input = parsed.data
  authorizeLineKind(ctx, input.kind)
  const key = parseLineKey(opts.idempotencyKey)

  return withTx(async (tx) => {
    // §5.4 / §5.5: candado y alcance antes de la idempotencia (la repetición se re-autoriza).
    const locked = await lockEventInScope(tx, ctx, eventId)
    const run = async (): Promise<{ lineId: string }> => {
      const gate = await assertLineChange(tx, ctx, locked, 'add')
      if (gate.catalogOnly && input.kind !== 'PACKAGE' && input.kind !== 'SERVICE') {
        // Starter no tiene catálogo: el vendedor no puede sustituir el precio con abono cobrado.
        throw new ForbiddenError(
          currentPlan().name === 'starter'
            ? 'Con un abono ya cobrado, solo un administrador cambia el precio.'
            : 'Con abonos solo puedes agregar paquetes y servicios del catálogo.',
        )
      }
      const resolved = await resolveLine(tx, input)
      if (currentPlan().name === 'starter' && resolved.kind === 'BASE') {
        resolved.description = 'Precio del evento'
        resolved.quantity = 1
        resolved.amount = resolved.unitAmount
      }
      const event = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        include: { lines: { where: { removedAt: null } } },
      })
      let lines = event.lines
      // Starter sustituye su único importe: la línea BASE vigente se retira al guardar el nuevo.
      const retired =
        currentPlan().name === 'starter' ? lines.filter((line) => line.kind === 'BASE') : []
      const retiredTotal = retired.reduce((sum, line) => sum + line.amount, 0n)
      // Agregar una línea (paquete, servicio, importe libre o descuento) no pide motivo; solo
      // quitar (cambio aprobado por el usuario, 2026-11-14). En Starter, sustituir el precio por
      // uno menor quita parte del precio vigente: pide motivo; subirlo, no.
      const lowersPrice = retired.length > 0 && resolved.amount < retiredTotal
      const reason = gate.reasonToRemove && lowersPrice ? requireReason(opts) : null
      if (retired.length > 0) {
        // Con cobrado 0 se sustituye el precio. Con cobrado > 0, `assertLineChange` ya aplicó
        // `lineChangePolicy` y, si baja el precio, el motivo de P/A. Nunca dos BASE vigentes.
        await tx.eventLine.updateMany({
          where: { id: { in: retired.map((line) => line.id) } },
          data: { removedAt: new Date(), removedById: actorId(ctx) },
        })
        for (const line of retired) {
          await audit.record(tx, {
            actorId: actorId(ctx),
            actorLabel: actorLabel(ctx),
            action: 'event.removeLine',
            entity: 'Event',
            entityId: eventId,
            before: { lineId: line.id, amount: line.amount.toString() },
            ...(reason ? { reason } : {}),
          })
        }
        lines = lines.filter((line) => line.kind !== 'BASE')
      }

      if (
        resolved.kind === 'DISCOUNT' &&
        ctx.actor.kind === 'user' &&
        ctx.actor.role === 'SELLER'
      ) {
        const settings = await settingsQueries.getSettings(ctx)
        const positiveSum = lines
          .filter((l) => l.amount > 0n)
          .reduce((sum, l) => sum + l.amount, 0n)
        const existingDiscounts = lines
          .filter((l) => l.kind === 'DISCOUNT')
          .reduce((sum, l) => sum + -l.amount, 0n)
        const cap = applyBps(positiveSum, settings.sellerMaxDiscountBps)
        const totalDiscount = existingDiscounts + -resolved.amount
        if (totalDiscount > cap) {
          throw new ValidationError('El descuento excede el máximo permitido para tu rol', 'amount')
        }
      }

      // §5.6: el total contratado nunca queda negativo, sea quien sea el actor.
      const activeTotal = lines.reduce((sum, l) => sum + l.amount, 0n)
      if (activeTotal + resolved.amount < 0n) {
        throw new ValidationError('El total contratado no puede quedar negativo', 'amount')
      }

      const line = await tx.eventLine.create({
        data: {
          eventId,
          kind: resolved.kind,
          description: resolved.description,
          quantity: resolved.quantity,
          unitAmount: resolved.unitAmount,
          amount: resolved.amount,
          sourceId: resolved.sourceId,
        },
      })

      // Cotizar exige dejar algo positivo que cobrar: una línea de descuento sola (o cualquier
      // combinación que no deje ninguna línea con importe > 0) no cuenta como cotización todavía.
      const hasPositiveLine = resolved.amount > 0n || lines.some((l) => l.amount > 0n)
      if (event.status === 'DRAFT' && hasPositiveLine) {
        const moved = await tx.event.updateMany({
          where: { id: eventId, status: 'DRAFT' },
          data: { status: 'QUOTED' },
        })
        if (moved.count !== 1) throw stateChanged()
        const customer = await tx.customer.findUnique({ where: { id: event.customerId } })
        if (customer && customer.pipelineStage === 'CONTACTADO') {
          await tx.customer.update({
            where: { id: customer.id },
            data: { pipelineStage: 'COTIZADO' },
          })
        }
      }

      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.addLine',
        entity: 'Event',
        entityId: eventId,
        after: { kind: resolved.kind, amount: resolved.amount.toString() },
        ...(reason ? { reason } : {}),
      })
      await notifyEventChangedInTx(
        tx,
        ctx,
        eventId,
        compact([
          textChange('line', null, `Se agregó: ${resolved.description}`),
          totalChange(contracted(event.lines), activeTotal + resolved.amount),
        ]),
      )

      return { lineId: line.id }
    }
    if (!key) return run()
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.line.add',
        key,
        actorId: actorId(ctx),
        request: { eventId, line: input, reason: opts.reason ?? null },
      },
      run,
    )
    return data
  })
}

export async function removeEventLine(
  ctx: Ctx,
  eventId: string,
  lineId: string,
  opts: LineChangeOpts = {},
): Promise<{ lineId: string }> {
  authorize(ctx, 'event.price.catalog')
  const key = parseLineKey(opts.idempotencyKey)
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    const run = async (): Promise<{ lineId: string }> => {
      const gate = await assertLineChange(tx, ctx, locked, 'remove')
      const reason = gate.reasonToRemove ? requireReason(opts) : null
      const line = await tx.eventLine.findUnique({ where: { id: lineId } })
      if (!line || line.eventId !== eventId || line.removedAt) throw new NotFoundError('Línea')
      const rest = await tx.eventLine.findMany({
        where: { eventId, removedAt: null, id: { not: lineId } },
      })
      const restTotal = rest.reduce((sum, l) => sum + l.amount, 0n)
      if (restTotal < 0n) {
        throw new ValidationError(
          'Quitar esta línea dejaría el total contratado en negativo; quita antes el descuento',
          'lineId',
        )
      }
      // D-20: quien no fija importes libres no los quita, ni deja los descuentos sobre su tope.
      if (!can(ctx, 'event.price.free')) {
        if (line.kind === 'BASE') {
          throw new ForbiddenError('Solo un administrador puede quitar una línea de importe libre')
        }
        const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
        const positive = rest.filter((l) => l.amount > 0n).reduce((sum, l) => sum + l.amount, 0n)
        const discounts = rest
          .filter((l) => l.kind === 'DISCOUNT')
          .reduce((sum, l) => sum + -l.amount, 0n)
        if (discounts > applyBps(positive, settings.sellerMaxDiscountBps)) {
          throw new ValidationError(
            'Quitar esta línea dejaría un descuento mayor al que tu rol permite; pide ayuda a un administrador',
            'lineId',
          )
        }
      }
      // I-10: `EventLine` es histórico; quitar la anula y el contratado solo suma líneas vigentes.
      await tx.eventLine.update({
        where: { id: lineId },
        data: { removedAt: new Date(), removedById: actorId(ctx) },
      })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.removeLine',
        entity: 'Event',
        entityId: eventId,
        before: { lineId, amount: line.amount.toString() },
        ...(reason ? { reason } : {}),
      })
      await notifyEventChangedInTx(
        tx,
        ctx,
        eventId,
        compact([
          textChange('line', `Se quitó: ${line.description}`, null),
          totalChange(contracted([...rest, line]), contracted(rest)),
        ]),
      )
      return { lineId }
    }
    if (!key) return run()
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'event.line.remove',
        key,
        actorId: actorId(ctx),
        request: { eventId, lineId, reason: opts.reason ?? null },
      },
      run,
    )
    return data
  })
}
