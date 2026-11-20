import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { formatLongDate } from '@/lib/calendar-format'
import { prisma, withTx } from '@/lib/db'
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/errors'
import { assertNotPastDate } from '@/lib/past-date'
import { audit } from '@/modules/audit/service'
import { customersQueries, type DuplicateMatch } from '@/modules/customers/queries'
import { customersService } from '@/modules/customers/service'
import { createDraftSchema, type CreateDraftInput } from '@/modules/events/schemas'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { notifyEventCreatedInTx } from './system-notify'

export type QuickCaptureResult =
  | { kind: 'duplicate'; matches: DuplicateMatch[] }
  | { kind: 'created'; eventId: string; customerId: string }

export async function quickCapture(ctx: Ctx, raw: CreateDraftInput): Promise<QuickCaptureResult> {
  authorize(ctx, 'event.write')
  const parsed = createDraftSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new ValidationError(issue?.message ?? 'Datos inválidos', String(issue?.path[0] ?? ''))
  }
  const input = parsed.data

  let venue: Awaited<ReturnType<typeof venuesQueries.getInScope>>
  if (!input.venueId) {
    const venues = await venuesQueries.listForCtx(ctx)
    if (venues.length !== 1) throw new ValidationError('Elige un salón', 'venueId')
    venue = venues[0]!
  } else {
    // NotFound si no existe o está archivado; Forbidden fuera de alcance.
    venue = await venuesQueries.getInScope(ctx, input.venueId)
  }
  const venueId = venue.id

  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const sellerRow = await prisma.user.findUnique({ where: { id: ctx.actor.id } })
  if (!sellerRow) throw new NotFoundError('Vendedor')
  const companyRow = await settingsQueries.getCompany()
  // Hallazgo 22: la persona no anota una reserva nueva en un día que ya pasó (hoy sí).
  assertNotPastDate(input.interestDate, companyRow.timeZone, new Date())

  // L-0004: el borrador no ocupa, pero no se crea sobre una fecha que el salón ya tiene tomada.
  // Va antes del aviso de teléfono repetido (no se pide decidir sobre un duplicado que no se
  // guarda) y antes de la transacción (sin cliente, evento, auditoría ni aviso al grupo).
  const taken = await schedulingQueries.isVenueDateTaken({
    venueId,
    date: input.interestDate,
    occupancyMode: venue.occupancyMode,
    timeZone: companyRow.timeZone,
  })
  if (taken) {
    throw new ConflictError(
      'DATE_TAKEN',
      `${venue.name} ya está ocupado el ${formatLongDate(input.interestDate)}. Elige otra fecha.`,
    )
  }

  if (!input.customerId) {
    const matches = await customersQueries.findDuplicatesByPhone(ctx, input.newCustomer!.phone)
    if (matches.length > 0 && !input.confirmDuplicate) return { kind: 'duplicate', matches }
  }

  return withTx(async (tx) => {
    let customerId = input.customerId
    if (!customerId) {
      const created = await customersService.createInTx(tx, ctx, input.newCustomer!)
      customerId = created.id
    } else {
      const existing = await tx.customer.findUnique({ where: { id: customerId } })
      if (!existing || existing.archivedAt) throw new NotFoundError('Cliente')
    }

    const event = await tx.event.create({
      data: {
        customerId,
        venueId,
        sellerId: sellerRow.id,
        commissionRateBps: sellerRow.defaultCommissionBps,
        status: 'DRAFT',
        eventDate: input.interestDate,
        timeZone: companyRow.timeZone,
      },
    })
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'event.createDraft',
      entity: 'Event',
      entityId: event.id,
      after: { customerId, venueId, eventDate: input.interestDate },
    })
    // Los actores de sistema (siembras, importaciones) no generan avisos: lo garantiza `shouldNotify`.
    await notifyEventCreatedInTx(tx, ctx, event.id)
    return { kind: 'created' as const, eventId: event.id, customerId }
  })
}
