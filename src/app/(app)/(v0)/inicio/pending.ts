import type { DocumentKind } from '@/generated/prisma/enums'
import { queueHref } from '@/app/(app)/cobros/skip'
import { can, scopeFilter, type Ctx } from '@/lib/authz'
import { formatShortDate } from '@/lib/calendar-format'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { commissionsQueries } from '@/modules/commissions/queries'
import { DOCUMENT_TITLE } from '@/modules/documents/domain/labels'
import { notificationsQueries } from '@/modules/notifications/queries'
import {
  balanceOf,
  collected,
  contracted,
  depositRuleFor,
  indicators,
  minDeposit,
  reviewAmount,
} from '@/modules/payments/domain/balance'
import { reviewQueries } from '@/modules/payments/review-queries'
import type { HomePending } from './home-kpis'

type HomePendingEvent = {
  id: string
  customerName: string
  eventDate: LocalDate
}

type HomePendingDocument = {
  id: string
  kind: DocumentKind
  eventId: string
  customerName: string
  eventDate: LocalDate
}

/** Los tres avisos de V7, ya filtrados por quien llama. Listas vacías no agregan filas. */
export function describeHomePendings(input: {
  apartadosConAbono: readonly HomePendingEvent[]
  anticiposCortos: readonly HomePendingEvent[]
  documentosFallidos: readonly HomePendingDocument[]
}): HomePending[] {
  const person = (row: HomePendingEvent) =>
    `${row.customerName} · ${formatShortDate(row.eventDate)}`
  return [
    ...input.apartadosConAbono.map((row) => ({
      id: `apartado-vencido:${row.id}`,
      title: 'Apartado vencido con abono',
      detail: person(row),
      href: `/eventos/${row.id}`,
      tone: 'danger' as const,
    })),
    ...input.anticiposCortos.map((row) => ({
      id: `anticipo-insuficiente:${row.id}`,
      title: 'Confirmado con anticipo insuficiente',
      detail: person(row),
      href: `/eventos/${row.id}`,
      tone: 'warning' as const,
    })),
    ...input.documentosFallidos.map((row) => ({
      id: `documento-fallido:${row.id}`,
      title: 'No se pudo generar',
      detail: `${DOCUMENT_TITLE[row.kind]} · ${row.customerName} · ${formatShortDate(row.eventDate)}`,
      href: `/eventos/${row.eventId}?tab=documentos`,
      tone: 'warning' as const,
    })),
  ]
}

function eventScope(ctx: Ctx, venueId: string | undefined) {
  const scope = scopeFilter(ctx)
  if (!venueId) return scope
  if (ctx.venueIds === 'ALL') return { venueId }
  return { venueId: { in: ctx.venueIds.filter((id) => id === venueId) } }
}

/**
 * Solo P/A (decisión 5 de V6a): abonos por revisar y apartados vencidos con dinero solo en revisión.
 * Con un salón elegido, el enlace abre /cobros en ese mismo salón para que el N coincida.
 */
export async function loadHomePending(ctx: Ctx, venueId?: string): Promise<HomePending[]> {
  if (!can(ctx, 'payment.review')) return []
  const [count, stuck, overBase, uncertain] = await Promise.all([
    reviewQueries.count(ctx, venueId),
    reviewQueries.holdsExpiredInReview(ctx, venueId),
    can(ctx, 'commission.manage')
      ? commissionsQueries.countOverBaseEvents(ctx, venueId)
      : Promise.resolve(0),
    can(ctx, 'message.manage') ? countUncertainOrZero(ctx) : Promise.resolve(0),
  ])
  const items: HomePending[] = []
  if (count > 0) {
    items.push({
      id: 'abonos-por-revisar',
      title: `Abonos por revisar (${count})`,
      detail: 'Transferencias y depósitos esperando que los revises',
      href: queueHref(venueId ?? 'todos'),
      tone: 'warning',
    })
  }
  for (const event of stuck) {
    items.push({
      id: `apartado-en-revision:${event.eventId}`,
      title: 'Apartado vencido con abono en revisión',
      detail: `${event.customerName} · ${formatShortDate(event.eventDate as LocalDate)}`,
      href: `/eventos/${event.eventId}`,
      tone: 'danger',
    })
  }
  if (overBase > 0) {
    items.push({
      id: 'comision-sobre-base',
      title: `Eventos con comisión sobre la base (${overBase})`,
      detail: 'El contratado bajó de lo ya comisionado.',
      href: '/comisiones',
      tone: 'warning',
    })
  }
  if (uncertain > 0) {
    items.push({
      id: 'mensajes-inciertos',
      title: `Mensajes inciertos (${uncertain})`,
      detail: 'No se sabe si el WhatsApp llegó.',
      href: '/mensajes?estado=inciertos',
      tone: 'warning',
    })
  }
  return items.concat(describeHomePendings(await collectHomePendings(ctx, venueId)))
}

async function collectHomePendings(ctx: Ctx, venueId?: string) {
  const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
  const modules = parseEnabledModules(settings.enabledModules)
  const now = new Date()
  const scope = eventScope(ctx, venueId)
  const events = await prisma.event.findMany({
    where: { status: { in: ['HOLD', 'CONFIRMED'] }, ...scope },
    orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      status: true,
      holdExpiresAt: true,
      eventDate: true,
      timeZone: true,
      cancellationChargeAmount: true,
      customer: { select: { name: true } },
      venue: { select: { depositRuleType: true, depositRuleValue: true } },
      lines: { where: { removedAt: null }, select: { amount: true } },
      payments: {
        select: {
          amount: true,
          status: true,
          refunds: { select: { amount: true, status: true } },
        },
      },
    },
  })
  const apartadosConAbono: HomePendingEvent[] = []
  const anticiposCortos: HomePendingEvent[] = []
  for (const event of events) {
    const contractedNow = contracted(event.lines)
    const inReview = reviewAmount(event.payments)
    const balance = balanceOf({
      status: event.status,
      cancellationChargeAmount: event.cancellationChargeAmount,
      contracted: contractedNow,
      collected: collected(
        event.payments,
        event.payments.flatMap((payment) => payment.refunds),
      ),
    })
    const flags = indicators({
      status: event.status,
      holdExpiresAt: event.holdExpiresAt,
      eventDate: event.eventDate,
      balance,
      minDeposit: minDeposit(depositRuleFor(event.venue, settings), contractedNow),
      settlementDaysBefore: settings.settlementDaysBefore,
      today: instantToLocal(now, event.timeZone).date,
      now,
      inReview,
    })
    const row = { id: event.id, customerName: event.customer.name, eventDate: event.eventDate }
    if (flags.apartadoVencidoConAbono) apartadosConAbono.push(row)
    if (flags.anticipoInsuficiente) anticiposCortos.push(row)
  }
  const documentosFallidos = modules.documents
    ? (
        await prisma.issuedDocument.findMany({
          where: { renderStatus: 'FAILED', event: scope },
          orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            kind: true,
            event: {
              select: { id: true, eventDate: true, customer: { select: { name: true } } },
            },
          },
        })
      ).map((doc) => ({
        id: doc.id,
        kind: doc.kind,
        eventId: doc.event.id,
        customerName: doc.event.customer.name,
        eventDate: doc.event.eventDate,
      }))
    : []
  return { apartadosConAbono, anticiposCortos, documentosFallidos }
}

async function countUncertainOrZero(ctx: Ctx): Promise<number> {
  try {
    return await notificationsQueries.countUncertain(ctx)
  } catch (e) {
    if (e instanceof ForbiddenError) return 0
    throw e
  }
}
