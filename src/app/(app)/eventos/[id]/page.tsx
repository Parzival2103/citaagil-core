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
import { nonMonetaryFields } from '@/modules/events/domain/non-monetary'
import { eventsQueries } from '@/modules/events/queries'
import { lineChangePolicy, paymentAvailability } from '@/modules/payments/domain/movements'
import { paymentsQueries } from '@/modules/payments/queries'
import { schedulingQueries } from '@/modules/scheduling/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import type { DocumentView } from './documents-tab'
import { EventDetailView } from './event-detail-view'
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
  const plan = currentPlan().name
  const documentsArea = areaOn(plan, 'documents')
  const [history, occupancy, sellers, paid, commission, settings] = await Promise.all([
    eventsQueries.listHistory(ctx, event.id),
    schedulingQueries.getEventOccupancy(ctx, event.id),
    canManage ? eventsQueries.listSellerCandidates(ctx, event.venueId) : Promise.resolve([]),
    paymentsQueries.forEvent(ctx, event.id),
    can(ctx, 'commission.manage')
      ? commissionsQueries.forEvent(ctx, event.id)
      : Promise.resolve(null),
    settingsQueries.getSettings(ctx),
  ])
  const receipts = documentsArea
    ? await documentsQueries.receiptsForEvent(ctx, event.id)
    : new Map<string, ReceiptRow>()
  const role = ctx.actor.kind === 'user' ? ctx.actor.role : 'SELLER'
  const now = new Date()
  const localDay = (at: Date) => instantToLocal(at, paid.timeZone).date
  const documentRows = documentsArea ? await documentsQueries.forEvent(ctx, event.id) : []
  const contractRows = documentRows.filter((d) => d.kind === 'CONTRACT')
  const currentContract = contractRows.find((d) => d.supersededByFolio === null) ?? null
  // Misma fecha de anulación que Pagos pasa a `ReceiptChip` (`payment.reversal.on`).
  const reversedOnByPayment = new Map(
    paid.payments.flatMap((p) => (p.reversal ? [[p.id, localDay(p.reversal.at)] as const] : [])),
  )
  const amountByPayment = new Map(paid.payments.map((p) => [p.id, formatMoney(p.amount)] as const))
  const documentViews: DocumentView[] = documentRows.map((d) => ({
    id: d.id,
    kind: d.kind,
    folio: d.folio,
    status: d.renderStatus,
    issuedLabel: formatInstant(d.issuedAt, event.timeZone),
    reason: d.reason,
    supersededByFolio: d.supersededByFolio,
    reversedOn:
      d.kind === 'RECEIPT' && d.paymentId ? (reversedOnByPayment.get(d.paymentId) ?? null) : null,
    amount: d.kind === 'RECEIPT' && d.paymentId ? (amountByPayment.get(d.paymentId) ?? null) : null,
    version: d.kind === 'CONTRACT' ? contractRows.findIndex((c) => c.id === d.id) + 1 : null,
  }))
  const { balance, minDeposit, indicators } = paid.money
  const availability = paymentAvailability({
    role,
    status: event.status,
    holdExpired:
      event.status === 'HOLD' && event.holdExpiresAt !== null && event.holdExpiresAt <= now,
  })
  const addPolicy = lineChangePolicy({
    role,
    status: event.status,
    collected: balance.collected,
    action: 'add',
  })
  const removePolicy = lineChangePolicy({
    role,
    status: event.status,
    collected: balance.collected,
    action: 'remove',
  })
  const dataFields = nonMonetaryFields(role, event.status)
  const tz = company.timeZone
  const today = localDay(now)

  const cobrosArea = areaOn(plan, 'cobros')
  const showEventExpenses = areaOn(plan, 'expenses') && can(ctx, 'expense.venue')
  let eventExpenses: EventExpensesView | null = null
  if (showEventExpenses) {
    if (event.status === 'DRAFT' || event.status === 'QUOTED') {
      eventExpenses = { kind: 'pending' }
    } else if (canRegisterEventExpense(event.status)) {
      const expenseRows = await prisma.expense.findMany({
        where: { eventId: event.id },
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
    beneficiaryMap.set(event.sellerId, event.seller.name)
    const entryBeneficiaries = await prisma.commissionEntry.findMany({
      where: { eventId: event.id },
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
          id: event.id,
          status: event.status,
          eventDate: event.eventDate,
          startLocal: event.startLocal,
          endLocal: event.endLocal,
          endsNextDay: event.endsNextDay,
          attendees: event.attendees,
          type: event.type,
          notes: event.notes,
          cancellationChargeAmount: event.cancellationChargeAmount?.toString() ?? null,
          holdExpiresLabel: event.holdExpiresAt ? formatInstant(event.holdExpiresAt, tz) : null,
          occupancyLabel: occupancy
            ? `${formatInstant(occupancy.start, tz)} a ${formatInstant(occupancy.end, tz)}`
            : null,
          customer: { name: event.customer.name },
          venue: {
            id: event.venueId,
            name: event.venue.name,
            occupancyMode: event.venue.occupancyMode,
            capacity: event.venue.capacity,
          },
          seller: { id: event.sellerId, name: event.seller.name },
          lines: event.lines.map((l) => ({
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
          customerPhone: event.customer.phone,
        }}
        documentsTab={{
          rows: documentViews,
          canIssueContract:
            can(ctx, 'document.issue') &&
            (event.status === 'CONFIRMED' || event.status === 'COMPLETED') &&
            contractRows.length === 0,
          canReissueContract:
            can(ctx, 'document.reissue') &&
            event.status === 'CONFIRMED' &&
            currentContract !== null,
          canIssueStatement: can(ctx, 'document.issue') && event.status !== 'DRAFT',
          autoIssueContract: settings.autoIssueContract,
          eventCancelled: event.status === 'CANCELLED',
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
          event.status,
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
                reasonRequired:
                  addPolicy.reasonRequired || (removePolicy.allowed && removePolicy.reasonRequired),
                message: null,
              }
            : {
                editable: false,
                canRemove: false,
                catalogOnly: false,
                reasonRequired: false,
                message: addPolicy.message,
              }
        }
        dataFields={dataFields}
        history={history.map((row) => ({
          id: row.id,
          atLabel: formatInstant(row.at, company.timeZone),
          action: row.action,
          actorName: row.actorName,
          reason: row.reason,
        }))}
        canHold={can(ctx, 'event.hold')}
        canComplete={
          event.status === 'CONFIRMED' && occupancy !== null && occupancy.end <= new Date()
        }
        venues={venueList.map((v) => ({ id: v.id, name: v.name, occupancyMode: v.occupancyMode }))}
        initialTab={
          requestedTab === 'documentos' && documentsArea
            ? 'documentos'
            : 'datos'
        }
      />
    </Page>
  )
}
