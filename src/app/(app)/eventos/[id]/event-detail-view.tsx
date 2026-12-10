'use client'

import { useState } from 'react'
import { Tabs } from '@/components/ui/tabs'
import { EventActions } from './event-actions'
import { EventComments } from './event-comments'
import { paymentEntryKind } from './payment-entry-kind'
import { hasEventActions } from './event-action-rules'
import { EventDataForm, EventDataSummary } from './event-data-tab'
import { EventHeader } from './event-header'
import { EventHistoryTab } from './event-history-tab'
import { EventPriceTab } from './event-price-tab'
import type {
  CatalogOption,
  CommentRow,
  EventDetail,
  HistoryRow,
  SellerOption,
} from './event-types'
import type { GuaranteeBlockView } from './guarantee-rules'
import {
  PaymentsTab,
  type AvailabilityView,
  type DocumentsView,
  type MoneyView,
  type EventExpensesView,
  type PaymentView,
} from './payments-tab'
import { DocumentsTab, type DocumentsTabView } from './documents-tab'
import { SchedulingActions, type VenueOption } from './scheduling-actions'

const TABS = [
  { id: 'datos', label: 'Datos' },
  { id: 'precio', label: 'Precio' },
  { id: 'pagos', label: 'Pagos' },
  { id: 'documentos', label: 'Documentos', short: 'Docs' },
  { id: 'historial', label: 'Historial' },
  { id: 'acciones', label: 'Acciones' },
] as const
type TabId = (typeof TABS)[number]['id']

export function EventDetailView({
  event,
  packages,
  services,
  sellers,
  role,
  history,
  canHold,
  canComplete,
  venues,
  money,
  payments,
  documents,
  documentsTab,
  availability,
  canBackdate,
  canReverse,
  canRefund,
  refundAllowed,
  overBase,
  today,
  singlePrice = false,
  requireProof = true,
  documentsArea = true,
  showDepositWarning = true,
  pricePolicy,
  dataFields,
  comments = null,
  eventExpenses,
  commissionAdjust,
  showCommissionActions,
  initialTab,
  guarantee,
}: {
  event: EventDetail
  packages: CatalogOption[]
  services: CatalogOption[]
  sellers: SellerOption[]
  role: 'OWNER' | 'ADMIN' | 'SELLER'
  history: HistoryRow[]
  canHold: boolean
  canComplete: boolean
  venues: VenueOption[]
  money: MoneyView
  payments: PaymentView[]
  documents: DocumentsView
  documentsTab: DocumentsTabView
  availability: AvailabilityView
  canBackdate: boolean
  canReverse: boolean
  canRefund: boolean
  refundAllowed: boolean
  overBase: boolean
  today: string
  /** Starter: un importe, sin catálogo. */
  singlePrice?: boolean
  /** Transferencia y depósito piden comprobante fuera de Starter. */
  requireProof?: boolean
  /** Pestaña Documentos y el aviso de liquidar. Starter no tiene documentos. */
  documentsArea?: boolean
  /** Aviso de anticipo insuficiente. Starter no tiene Cobros. */
  showDepositWarning?: boolean
  pricePolicy: {
    editable: boolean
    canRemove: boolean
    catalogOnly: boolean
    reasonToRemove: boolean
    message: string | null
  }
  dataFields: { editable: boolean; date: boolean; type: boolean }
  /** D-37: solo en un evento realizado; `null` no pinta la sección. */
  comments?: { canWrite: boolean; rows: CommentRow[] } | null
  eventExpenses: EventExpensesView | null
  commissionAdjust: { beneficiaries: readonly { id: string; name: string }[] } | null
  showCommissionActions: boolean
  initialTab?: TabId
  guarantee?: { view: GuaranteeBlockView; allowWithPayment: boolean } | undefined
}) {
  const [tab, setTab] = useState<TabId>(initialTab ?? 'datos')
  // I-04: el saldo viene del servidor (`paymentsQueries.forEvent`); aquí solo se formatea.
  const showSettle =
    documentsArea &&
    (event.status === 'HOLD' || event.status === 'CONFIRMED') &&
    BigInt(money.pending) > 0n
  const canManage = role !== 'SELLER'
  const schedulingEvent = {
    id: event.id,
    status: event.status,
    eventDate: event.eventDate,
    venueId: event.venue.id,
    occupancyMode: event.venue.occupancyMode,
    startLocal: event.startLocal,
    endLocal: event.endLocal,
    endsNextDay: event.endsNextDay,
  }
  const entryKind = paymentEntryKind({
    status: event.status,
    paymentAllowed: availability.allowed,
    canHold,
    canManage,
    occupancyMode: event.venue.occupancyMode,
  })
  const visibleTabs = TABS.filter(
    (t) =>
      (t.id !== 'documentos' || (documents.enabled && documentsArea)) &&
      (t.id !== 'acciones' ||
        hasEventActions(event.status, canManage, { commissionAdjust: showCommissionActions })),
  )
  // Si la pestaña elegida desaparece (p. ej. al cancelar el evento), se vuelve a Datos.
  const current: TabId = visibleTabs.some((t) => t.id === tab) ? tab : 'datos'

  return (
    <div>
      <EventHeader
        event={event}
        money={money}
        showSettle={showSettle}
        overBase={overBase}
        showDepositWarning={showDepositWarning}
      />
      <Tabs
        label="Secciones del evento"
        tabs={visibleTabs.map((t) => ({ ...t }))}
        value={current}
        onValueChange={(next) => setTab(next as TabId)}
      >
        {current === 'datos' ? (
          dataFields.editable ? (
            <EventDataForm
              key={`${event.eventDate}\0${event.attendees ?? ''}\0${event.type ?? ''}\0${event.notes ?? ''}`}
              event={event}
              fields={dataFields}
              today={today}
            />
          ) : (
            <div className="grid gap-6">
              <EventDataSummary event={event} />
              {comments ? <EventComments eventId={event.id} {...comments} /> : null}
            </div>
          )
        ) : null}
        {current === 'precio' ? (
          <EventPriceTab
            event={event}
            packages={packages}
            services={services}
            canFreePrice={canManage}
            editable={pricePolicy.editable}
            canRemove={pricePolicy.canRemove}
            catalogOnly={pricePolicy.catalogOnly}
            reasonToRemove={pricePolicy.reasonToRemove}
            lockedMessage={pricePolicy.message}
            singlePrice={singlePrice}
          />
        ) : null}
        {current === 'pagos' ? (
          <PaymentsTab
            eventId={event.id}
            status={event.status}
            money={money}
            payments={payments}
            documents={documents}
            availability={availability}
            canBackdate={canBackdate}
            canReverse={canReverse}
            canRefund={canRefund}
            refundAllowed={refundAllowed}
            today={today}
            eventExpenses={eventExpenses}
            requireProof={requireProof}
            guarantee={guarantee}
            entry={{
              kind: entryKind,
              hold:
                entryKind === 'hold'
                  ? {
                      event: schedulingEvent,
                      canManage,
                      canBackdate,
                      today,
                      requireProof,
                      allowGuarantee: guarantee?.allowWithPayment ?? false,
                    }
                  : null,
            }}
            reservation={
              <SchedulingActions
                key={event.status}
                event={schedulingEvent}
                canHold={canHold}
                canManage={canManage}
                canBackdate={canBackdate}
                today={today}
                requireProof={requireProof}
                allowGuarantee={guarantee?.allowWithPayment ?? false}
                holdInEntry={entryKind === 'hold'}
              />
            }
          />
        ) : null}
        {current === 'documentos' && documents.enabled && documentsArea ? (
          <DocumentsTab eventId={event.id} view={documentsTab} share={documents} />
        ) : null}
        {current === 'historial' ? <EventHistoryTab rows={history} /> : null}
        {current === 'acciones' ? (
          <EventActions
            event={event}
            canManage={canManage}
            sellers={sellers}
            maxCharge={money.contracted}
            commissionAdjust={commissionAdjust}
            venues={venues}
            today={today}
            canComplete={canComplete}
          />
        ) : null}
      </Tabs>
    </div>
  )
}
