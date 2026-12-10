import { notFound } from 'next/navigation'
import { Page } from '@/components/layout/page'
import { requireCtx } from '@/lib/authz/server'
import { can } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { formatLongDate } from '@/lib/calendar-format'
import { isAppError } from '@/lib/errors'
import { formatMoney } from '@/lib/money'
import { areaOn, currentPlan } from '@/lib/plan'
import { instantToLocal } from '@/lib/time'
import { catalogQueries } from '@/modules/catalog/queries'
import { commissionsQueries } from '@/modules/commissions/queries'
import { documentsQueries, type ReceiptRow } from '@/modules/documents/queries'
import { commentAccess } from '@/modules/events/domain/comments'
import { nonMonetaryFields } from '@/modules/events/domain/non-monetary'
import { eventsQueries } from '@/modules/events/queries'
import { guaranteesQueries } from '@/modules/guarantees/queries'
import { lineChangePolicy, paymentAvailability } from '@/modules/payments/domain/movements'
import { paymentsQueries } from '@/modules/payments/queries'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import type { DocumentView } from './documents-tab'
import { EventDetailView } from './event-detail-view'
import { EventRowView } from './event-row-view'
import { canRegisterEventExpense } from '@/modules/expenses/domain'
import { EXPENSE_CATEGORY_LABEL } from '@/modules/reports/domain/cash'
import type { EventExpensesView } from './payments-tab'

export const instant = false

export const metadata = { title: 'Evento' }

function formatInstant(at: Date, timeZone: string): string {
  const local = instantToLocal(at, timeZone)
  return `${formatLongDate(local.date)}, ${local.time}`
}

export default async function EventoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { id } = await params
  const q = await searchParams
  const requestedTab = typeof q.tab === 'string' ? q.tab : undefined
  const ctx = await requireCtx()
  const canManage = ctx.actor.kind === 'user' && ctx.actor.role !== 'SELLER'
  const [company, venueList, event, packages, services] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    eventsQueries.getDetailInScope(ctx, id).catch((error: unknown) => {
      if (isAppError(error) && (error.code === 'NOT_FOUND' || error.code === 'FORBIDDEN'))
        return null
      throw error
    }),
    catalogQueries.listPackages(ctx),
    catalogQueries.listServices(ctx),
  ])
  if (!event) notFound()
  if (event.visibility === 'row') {
    return (
      <Page>
        <EventRowView row={event} />
      </Page>
    )
  }
  const detail = event.event
  const plan = currentPlan().name
  const documentsArea = areaOn(plan, 'documents')
  const [history, occupancy, sellers, paid, commission, settings, held] = await Promise.all([
    eventsQueries.listHistory(ctx, detail.id),
    schedulingQueries.getEventOccupancy(ctx, detail.id),
    canManage ? eventsQueries.listSellerCandidates(ctx, detail.venueId) : Promise.resolve([]),
    paymentsQueries.forEvent(ctx, detail.id),
    can(ctx, 'commission.manage')
      ? commissionsQueries.forEvent(ctx, detail.id)
      : Promise.resolve(null),
    settingsQueries.getSettings(ctx),
    guaranteesQueries.forEvent(ctx, detail.id),
  ])
  const receipts = documentsArea
    ? await documentsQueries.receiptsForEvent(ctx, detail.id)
    : new Map<string, ReceiptRow>()
  const role = ctx.actor.kind === 'user' ? ctx.actor.role : 'SELLER'
  const now = new Date()
  const localDay = (at: Date) => instantToLocal(at, paid.timeZone).date
  const documentRows = documentsArea ? await documentsQueries.forEvent(ctx, detail.id) : []
  const contractRows = documentRows.filter((d) => d.kind === 'CONTRACT')
  const currentContract = contractRows.find((d) => d.supersededByFolio === null) ?? null
  // Misma fecha de anulación que Pagos pasa a `ReceiptChip` (`payment.reversal.on`).
  const reversedOnByPayment = new Map(
    paid.payments.flatMap((p) => (p.reversal ? [[p.id, localDay(p.reversal.at)] as const] : [])),
  )
  const amountByPayment = new Map(paid.payments.map((p) => [p.id, formatMoney(p.amount)] as const))
  // El recibo de una garantía sola no tiene abono: su importe y su anulación salen de la garantía.
  const guaranteeById = new Map(held.guarantees.map((g) => [g.id, g] as const))
  const receiptFacts = (d: {
    kind: string
    paymentId: string | null
    guaranteeId: string | null
  }) => {
    const own = d.paymentId === null ? guaranteeById.get(d.guaranteeId ?? '') : undefined
    if (own) {
      return {
        guarantee: true,
        reversedOn: own.state === 'VOIDED' && own.closed ? localDay(own.closed.at) : null,
        amount: formatMoney(own.amount),
      }
    }
    const paymentId = d.kind === 'RECEIPT' ? d.paymentId : null
    return {
      guarantee: false,
      reversedOn: paymentId ? (reversedOnByPayment.get(paymentId) ?? null) : null,
      amount: paymentId ? (amountByPayment.get(paymentId) ?? null) : null,
    }
  }
  const documentViews: DocumentView[] = documentRows.map((d) => ({
    id: d.id,
    kind: d.kind,
    folio: d.folio,
    status: d.renderStatus,
    issuedLabel: formatInstant(d.issuedAt, detail.timeZone),
    reason: d.reason,
    supersededByFolio: d.supersededByFolio,
    ...receiptFacts(d),
    version: d.kind === 'CONTRACT' ? contractRows.findIndex((c) => c.id === d.id) + 1 : null,
  }))
  const { balance, minDeposit, indicators } = paid.money
  const holdExpired =
    detail.status === 'HOLD' && detail.holdExpiresAt !== null && detail.holdExpiresAt <= now
  const availability = paymentAvailability({ role, status: detail.status, holdExpired })
  const addPolicy = lineChangePolicy({
    role,
    status: detail.status,
    collected: balance.collected,
    action: 'add',
  })
  const removePolicy = lineChangePolicy({
    role,
    status: detail.status,
    collected: balance.collected,
    action: 'remove',
  })
  const dataFields = nonMonetaryFields(role, detail.status)
  const commentRules = commentAccess(role, detail.status)
  const comments = commentRules.visible ? await eventsQueries.listComments(ctx, detail.id) : []
  const tz = company.timeZone
  const today = localDay(now)

  const cobrosArea = areaOn(plan, 'cobros')
  const showEventExpenses = areaOn(plan, 'expenses') && can(ctx, 'expense.venue')
  let eventExpenses: EventExpensesView | null = null
  if (showEventExpenses) {
    if (detail.status === 'DRAFT' || detail.status === 'QUOTED') {
      eventExpenses = { kind: 'pending' }
    } else if (canRegisterEventExpense(detail.status)) {
      const expenseRows = await prisma.expense.findMany({
        where: { eventId: detail.id },
        orderBy: { spentAt: 'desc' },
        select: {
          id: true,
          amount: true,
          category: true,
          concept: true,
          note: true,
          status: true,
        },
      })
      eventExpenses = {
        kind: 'active',
        expenses: expenseRows.map((row) => ({
          id: row.id,
          amount: row.amount.toString(),
          categoryLabel: EXPENSE_CATEGORY_LABEL[row.category],
          concept: row.concept,
          note: row.note,
          status: row.status,
        })),
        canBackdate: role !== 'SELLER',
        today,
      }
    }
  }

  const showCommissionAdjust =
    canManage && can(ctx, 'commission.manage') && areaOn(plan, 'commissions')
  let commissionAdjust: { beneficiaries: { id: string; name: string }[] } | null = null
  if (showCommissionAdjust) {
    const beneficiaryMap = new Map<string, string>()
    beneficiaryMap.set(detail.sellerId, detail.seller.name)
    const entryBeneficiaries = await prisma.commissionEntry.findMany({
      where: { eventId: detail.id },
      distinct: ['beneficiaryUserId'],
      select: { beneficiaryUserId: true, beneficiary: { select: { name: true } } },
    })
    for (const row of entryBeneficiaries) {
      beneficiaryMap.set(row.beneficiaryUserId, row.beneficiary.name)
    }
    commissionAdjust = {
      beneficiaries: [...beneficiaryMap.entries()].map(([id, name]) => ({ id, name })),
    }
  }
  const showCommissionActions =
    commissionAdjust !== null && commissionAdjust.beneficiaries.length > 0

  return (
    <Page>
      <EventDetailView
        event={{
          id: detail.id,
          status: detail.status,
          eventDate: detail.eventDate,
          startLocal: detail.startLocal,
          endLocal: detail.endLocal,
          endsNextDay: detail.endsNextDay,
          attendees: detail.attendees,
          type: detail.type,
          notes: detail.notes,
          cancellationChargeAmount: detail.cancellationChargeAmount?.toString() ?? null,
          holdExpiresLabel: detail.holdExpiresAt ? formatInstant(detail.holdExpiresAt, tz) : null,
          holdExpired,
          occupies: occupancy !== null,
          customer: { name: detail.customer.name },
          venue: {
            id: detail.venueId,
            name: detail.venue.name,
            occupancyMode: detail.venue.occupancyMode,
            capacity: detail.venue.capacity,
          },
          seller: { id: detail.sellerId, name: detail.seller.name },
          lines: detail.lines.map((l) => ({
            id: l.id,
            description: l.description,
            quantity: l.quantity,
            amount: l.amount.toString(),
          })),
        }}
        packages={packages.map((p) => ({ id: p.id, name: p.name, price: p.price.toString() }))}
        services={services.map((s) => ({ id: s.id, name: s.name, price: s.price.toString() }))}
        sellers={sellers.map((s) => ({ id: s.id, name: s.name }))}
        role={role}
        money={{
          contracted: balance.contracted.toString(),
          collected: balance.collected.toString(),
          exigible: balance.exigible.toString(),
          pending: balance.pending.toString(),
          credit: balance.credit.toString(),
          minDeposit: minDeposit?.toString() ?? null,
          anticipoInsuficiente: indicators.anticipoInsuficiente,
          apartadoVencidoConAbono: indicators.apartadoVencidoConAbono,
          apartadoVencidoEnRevision: indicators.apartadoVencidoEnRevision,
          inReview: paid.money.inReview.toString(),
          liquidacionVencida: indicators.liquidacionVencida,
          settleBy: indicators.settleBy,
        }}
        payments={paid.payments.map((p) => ({
          id: p.id,
          amount: p.amount.toString(),
          method: p.method,
          status: p.status,
          paidOn: localDay(p.paidAt),
          recordedOn: localDay(p.recordedAt),
          reference: p.reference,
          note: p.note,
          registeredByName: p.registeredByName,
          reversal: p.reversal ? { on: localDay(p.reversal.at), reason: p.reversal.reason } : null,
          review: p.review
            ? {
                decision: p.review.decision,
                on: localDay(p.review.at),
                reason: p.review.reason,
                byName: p.review.byName,
              }
            : null,
          hasProof: p.hasProof,
          proofKind: p.proofKind,
          available: p.available.toString(),
          refunds: p.refunds.map((f) => ({
            id: f.id,
            amount: f.amount.toString(),
            method: f.method,
            status: f.status,
            refundedOn: localDay(f.refundedAt),
            reason: f.reason,
            void: f.void ? { on: localDay(f.void.at), reason: f.void.reason } : null,
          })),
          receipt: (() => {
            const r = receipts.get(p.id)
            return r ? { id: r.id, folio: r.folio, status: r.renderStatus } : null
          })(),
        }))}
        documents={{
          enabled: documentsArea,
          companyName: company.name,
          customerPhone: detail.customer.phone,
        }}
        documentsTab={{
          rows: documentViews,
          canIssueContract:
            can(ctx, 'document.issue') &&
            (detail.status === 'CONFIRMED' || detail.status === 'COMPLETED') &&
            contractRows.length === 0,
          canReissueContract:
            can(ctx, 'document.reissue') &&
            detail.status === 'CONFIRMED' &&
            currentContract !== null,
          canIssueStatement: can(ctx, 'document.issue') && detail.status !== 'DRAFT',
          autoIssueContract: settings.autoIssueContract,
          eventCancelled: detail.status === 'CANCELLED',
          currentContractFolio: currentContract?.folio ?? null,
        }}
        availability={
          availability.allowed
            ? { allowed: true }
            : { allowed: false, message: availability.message }
        }
        canBackdate={role !== 'SELLER'}
        canReverse={can(ctx, 'payment.reverse')}
        canRefund={can(ctx, 'refund.manage') && cobrosArea}
        refundAllowed={['HOLD', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED'].includes(
          detail.status,
        )}
        overBase={areaOn(plan, 'commissions') && (commission?.overBase ?? false)}
        singlePrice={plan === 'starter'}
        requireProof={plan !== 'starter'}
        documentsArea={documentsArea}
        showDepositWarning={cobrosArea}
        today={today}
        eventExpenses={eventExpenses}
        commissionAdjust={commissionAdjust}
        showCommissionActions={showCommissionActions}
        pricePolicy={
          addPolicy.allowed
            ? {
                editable: true,
                canRemove: removePolicy.allowed,
                catalogOnly: addPolicy.catalogOnly,
                reasonToRemove: removePolicy.allowed && removePolicy.reasonToRemove,
                message: null,
              }
            : {
                editable: false,
                canRemove: false,
                catalogOnly: false,
                reasonToRemove: false,
                message: addPolicy.message,
              }
        }
        dataFields={dataFields}
        comments={
          commentRules.visible
            ? {
                canWrite: commentRules.canWrite,
                rows: comments.map((c) => ({
                  id: c.id,
                  body: c.body,
                  authorName: c.authorName,
                  atLabel: formatInstant(c.at, company.timeZone),
                })),
              }
            : null
        }
        history={history.map((row) => ({
          id: row.id,
          atLabel: formatInstant(row.at, company.timeZone),
          action: row.action,
          actorName: row.actorName,
          reason: row.reason,
        }))}
        canHold={can(ctx, 'event.hold')}
        canComplete={
          detail.status === 'CONFIRMED' && occupancy !== null && occupancy.end <= new Date()
        }
        venues={venueList.map((v) => ({ id: v.id, name: v.name, occupancyMode: v.occupancyMode }))}
        initialTab={
          requestedTab === 'documentos' && documentsArea
            ? 'documentos'
            : requestedTab === 'pagos'
              ? 'pagos'
              : 'datos'
        }
        guarantee={{
          allowWithPayment: cobrosArea && detail.status !== 'CANCELLED' && !held.live,
          view: {
            canReceive: held.canReceive,
            canManage: held.canManage,
            eventStatus: detail.status,
            requireProof: plan !== 'starter',
            canBackdate: role !== 'SELLER',
            today,
            rows: held.guarantees.map((g) => {
              // La que entró con un abono comparte el recibo del abono.
              const receipt = g.paymentId ? undefined : receipts.get(g.id)
              return {
                id: g.id,
                amount: g.amount.toString(),
                state: g.state,
                retained: g.retained.toString(),
                returned: g.returned.toString(),
                method: g.method,
                receivedOn: localDay(g.receivedAt),
                registeredByName: g.registeredByName,
                paymentId: g.paymentId,
                closed: g.closed ? { on: localDay(g.closed.at), reason: g.closed.reason } : null,
                settlement: g.settlement
                  ? {
                      id: g.settlement.id,
                      reason: g.settlement.reason,
                      on: localDay(g.settlement.settledAt),
                    }
                  : null,
                proofKind: g.proofKind,
                receipt: receipt
                  ? { id: receipt.id, folio: receipt.folio, status: receipt.renderStatus }
                  : null,
              }
            }),
          },
        }}
      />
    </Page>
  )
}
