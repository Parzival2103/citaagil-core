import type { ZodIssue } from 'zod'
import type { Tx } from '@/lib/db'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { NotFoundError, ValidationError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { customersQueries, type DuplicateMatch } from './queries'
import {
  customerInputSchema,
  customerUpdateSchema,
  type CustomerInput,
  type CustomerUpdateInput,
} from './schemas'

function firstValidationIssue(issues: ZodIssue[]) {
  const issue = issues.find((i) => i.path[0] === 'phone') ?? issues[0]
  return {
    message: issue?.message ?? 'Datos inválidos',
    field: String(issue?.path[0] ?? ''),
  }
}

/** `exactOptionalPropertyTypes`: Prisma no acepta `campo?: T | undefined` explícito. */
function customerCreateData(input: ReturnType<typeof parseCreate>) {
  return {
    name: input.name,
    phone: input.phone,
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.origin !== undefined ? { origin: input.origin } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  }
}

function customerUpdateData(input: ReturnType<typeof parseUpdate>) {
  return {
    name: input.name,
    phone: input.phone,
    pipelineStage: input.pipelineStage,
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.origin !== undefined ? { origin: input.origin } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  }
}

function parseCreate(raw: CustomerInput) {
  const r = customerInputSchema.safeParse(raw)
  if (!r.success) {
    const { message, field } = firstValidationIssue(r.error.issues)
    throw new ValidationError(message, field)
  }
  return r.data
}

function parseUpdate(raw: CustomerUpdateInput) {
  const r = customerUpdateSchema.safeParse(raw)
  if (!r.success) {
    const { message, field } = firstValidationIssue(r.error.issues)
    throw new ValidationError(message, field)
  }
  return r.data
}

export type CreateCustomerResult =
  { kind: 'duplicate'; matches: DuplicateMatch[] } | { kind: 'created'; id: string }
export type UpdateCustomerResult =
  { kind: 'duplicate'; matches: DuplicateMatch[] } | { kind: 'updated' }

export const customersService = {
  /** Usado también por `src/usecases/quick-capture.ts` dentro de su propia transacción. */
  async createInTx(
    tx: Tx,
    ctx: Ctx,
    input: ReturnType<typeof parseCreate>,
  ): Promise<{ id: string }> {
    const data = customerCreateData(input)
    const c = await tx.customer.create({ data })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'customer.create',
      entity: 'Customer',
      entityId: c.id,
      after: data,
    })
    return { id: c.id }
  },
  /** D-30: alta desde el importador. Sin validación de captura: el teléfono puede venir vacío. */
  async importInTx(
    tx: Tx,
    ctx: Ctx,
    data: {
      name: string
      phone: string
      email: string | null
      origin: string | null
      notes: string | null
      pipelineStage: 'CONTACTADO' | 'COTIZADO' | 'SEGUIMIENTO' | 'GANADO' | 'PERDIDO'
      createdAt: Date
    },
    sourceKey: string,
  ): Promise<{ id: string }> {
    authorize(ctx, 'system.import')
    const c = await tx.customer.create({ data, select: { id: true } })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'import.customer',
      entity: 'Customer',
      entityId: c.id,
      // Sin nombre ni teléfono (diseño §5.5).
      after: { sourceKey, pipelineStage: data.pipelineStage, sinTelefono: data.phone === '' },
    })
    return c
  },
  async create(
    ctx: Ctx,
    raw: CustomerInput,
    opts: { confirmDuplicate?: boolean } = {},
  ): Promise<CreateCustomerResult> {
    authorize(ctx, 'customer.write')
    const input = parseCreate(raw)
    if (!opts.confirmDuplicate) {
      const matches = await customersQueries.findDuplicatesByPhone(ctx, input.phone)
      if (matches.length > 0) return { kind: 'duplicate', matches }
    }
    return withTx(async (tx) => {
      const { id } = await customersService.createInTx(tx, ctx, input)
      return { kind: 'created', id }
    })
  },
  async update(
    ctx: Ctx,
    id: string,
    raw: CustomerUpdateInput,
    opts: { confirmDuplicate?: boolean } = {},
  ): Promise<UpdateCustomerResult> {
    authorize(ctx, 'customer.write')
    const input = parseUpdate(raw)
    if (!opts.confirmDuplicate) {
      const matches = (await customersQueries.findDuplicatesByPhone(ctx, input.phone)).filter(
        (m) => m.id !== id,
      )
      if (matches.length > 0) return { kind: 'duplicate', matches }
    }
    await withTx(async (tx) => {
      const before = await tx.customer.findUnique({ where: { id } })
      if (!before || before.archivedAt) throw new NotFoundError('Cliente')
      const data = customerUpdateData(input)
      await tx.customer.update({ where: { id }, data })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'customer.update',
        entity: 'Customer',
        entityId: id,
        before,
        after: data,
      })
    })
    return { kind: 'updated' }
  },
  async archive(ctx: Ctx, id: string): Promise<void> {
    authorize(ctx, 'customer.archive')
    await withTx(async (tx) => {
      const before = await tx.customer.findUnique({ where: { id } })
      if (!before) throw new NotFoundError('Cliente')
      await tx.customer.update({ where: { id }, data: { archivedAt: new Date() } })
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'customer.archive',
        entity: 'Customer',
        entityId: id,
      })
    })
  },
}
