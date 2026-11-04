'use client'

import { useState, type ReactNode } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatShortDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { shareText } from '@/modules/documents/domain/share'
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/modules/payments/domain/labels'
import type { PaymentStatusName } from '@/modules/payments/domain/review'
import { voidRefundAction } from './actions'
import { ReceiptChip, type DocumentsView, type ReceiptView } from './receipt-chip'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../../use-submit'
import { useRefreshWhile } from './use-refresh-while'
import { Button } from '@/components/ui/button'
import { Wallet } from 'lucide-react'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { PaymentEntry, PaymentEntryButton } from './payment-entry'
import type { PaymentEntryKind } from './payment-entry-kind'
import type { HoldEntryProps } from './scheduling-actions'
import { listStackClass, raisedStackClass } from '@/components/ui/surface'
import { Field, controlClass } from '@/components/ui/field'
import { RefundPaymentForm } from './refund-payment-form'
import { ReversePaymentForm } from './reverse-payment-form'
import { expenseNoteLine } from '@/app/(app)/cobros/expense-note'
import { ExpenseSheet } from '@/app/(app)/cobros/expense-sheet'
import { ProofViewer } from '@/app/(app)/cobros/proof-viewer'
import { VoidExpenseForm } from '@/app/(app)/cobros/void-expense-form'
import { EXPENSE_STATUS_LABEL } from '@/modules/expenses/labels'

export type { DocumentsView, ReceiptView }

export type MoneyView = {
  contracted: string
  collected: string
  exigible: string
  pending: string
  credit: string
  minDeposit: string | null
  anticipoInsuficiente: boolean
  apartadoVencidoConAbono: boolean
  apartadoVencidoEnRevision: boolean
  inReview: string
  liquidacionVencida: boolean
  settleBy: string
}

export type RefundView = {
  id: string
  amount: string
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: 'POSTED' | 'VOIDED'
  refundedOn: string
  reason: string
  void: { on: string; reason: string } | null
}

export type PaymentView = {
  id: string
  amount: string
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  status: PaymentStatusName
  paidOn: string
  recordedOn: string
  reference: string | null
  note: string | null
  registeredByName: string
  reversal: { on: string; reason: string } | null
  review: {
    decision: 'ACCEPTED' | 'REJECTED'
    on: string
    reason: string | null
    byName: string
  } | null
  hasProof: boolean
  proofKind: 'IMAGE' | 'PDF' | null
  available: string
  refunds: RefundView[]
  receipt: ReceiptView | null
}

export type AvailabilityView = { allowed: true } | { allowed: false; message: string }

export type ExpenseView = {
  id: string
  amount: string
  categoryLabel: string
  concept: string
  note: string | null
  status: 'POSTED' | 'VOIDED'
}

export type EventExpensesView =
  | { kind: 'pending' }
  | {
      kind: 'active'
      expenses: ExpenseView[]
      canBackdate: boolean
      today: string
    }

function VoidRefundForm({ eventId, refund }: { eventId: string; refund: RefundView }) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit((fd) => voidRefundAction(eventId, refund.id, fd), {
    idempotent: true,
    onSuccess: () => setOpen(false),
  })
  const amount = formatMoney(BigInt(refund.amount))
  if (!open) {
    return (
      <Button variant="destructive" type="button" onClick={() => setOpen(true)}>
        Anular devolución de {amount}
      </Button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2 border border-destructive p-3">
      <p className="font-semibold">Anular devolución de {amount}</p>
      <p className="text-sm">
        Úsalo si la devolución no se hizo: el cobrado vuelve a subir {amount}.
      </p>
      <Field label="Motivo para anular la devolución" htmlFor="payme-5">
        <input name="reason" required minLength={3} maxLength={500} className={controlClass} />
      </Field>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <Button variant="destructive" loading={pending} type="submit">
          {pending ? 'Anulando…' : 'Confirmar anulación de la devolución'}
        </Button>
        <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
          No anular
        </Button>
      </div>
    </form>
  )
}

function PaymentItem({
  eventId,
  payment,
  documents,
  canReverse,
  canRefund,
  refundAllowed,
  canBackdate,
  today,
}: {
  eventId: string
  payment: PaymentView
  documents: DocumentsView
  canReverse: boolean
  canRefund: boolean
  refundAllowed: boolean
  canBackdate: boolean
  today: string
}) {
  const posted = payment.status === 'POSTED'
  const reversed = payment.status === 'REVERSED'
  const pendingReview = payment.status === 'PENDING_REVIEW'
  const rejected = payment.status === 'REJECTED'
  return (
    <li className={raisedStackClass}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold [overflow-wrap:anywhere]">
          {formatShortDate(payment.paidOn as LocalDate)}
        </p>
        <p
          className={`whitespace-nowrap tabular-nums ${reversed || rejected ? 'line-through' : ''}`}
        >
          {formatMoney(BigInt(payment.amount))}
        </p>
      </div>
      <p className="mt-0.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">
        {PAYMENT_METHOD_LABEL[payment.method]} · {payment.registeredByName}
        {payment.reference ? ` · ${payment.reference}` : ''}
      </p>
      {pendingReview ? (
        <p className="text-sm font-semibold text-warning">
          {PAYMENT_STATUS_LABEL.PENDING_REVIEW} · todavía no cuenta como cobrado
        </p>
      ) : null}
      {rejected && payment.review ? (
        <p className="text-sm font-semibold text-destructive [overflow-wrap:anywhere]">
          {PAYMENT_STATUS_LABEL.REJECTED} el {formatShortDate(payment.review.on as LocalDate)} ·
          Motivo: {payment.review.reason}
        </p>
      ) : null}
      {posted && payment.review?.decision === 'ACCEPTED' ? (
        <p className="text-sm text-muted-foreground">
          Aceptado el {formatShortDate(payment.review.on as LocalDate)} por {payment.review.byName}
        </p>
      ) : null}
      {payment.recordedOn !== payment.paidOn ? (
        <p className="text-sm text-muted-foreground">
          Registrado el {formatShortDate(payment.recordedOn as LocalDate)}
        </p>
      ) : null}
      {payment.note ? <p className="text-sm [overflow-wrap:anywhere]">{payment.note}</p> : null}
      {payment.reversal ? (
        <p className="text-sm font-semibold text-destructive [overflow-wrap:anywhere]">
          Anulado el {formatShortDate(payment.reversal.on as LocalDate)} · Motivo:{' '}
          {payment.reversal.reason}
        </p>
      ) : null}
      {payment.hasProof ? (
        <ProofViewer
          href={`/api/payment-proofs/${payment.id}`}
          label={`Comprobante del abono de ${formatMoney(BigInt(payment.amount))}`}
          kind={payment.proofKind === 'PDF' ? 'pdf' : 'image'}
          className="mt-1 inline-flex min-h-11 items-center font-semibold text-primary-on-page underline-offset-4 hover:underline"
        >
          Ver comprobante
        </ProofViewer>
      ) : null}
      {documents.enabled ? (
        payment.receipt ? (
          <ReceiptChip
            eventId={eventId}
            receipt={payment.receipt}
            reversedOn={payment.reversal?.on ?? null}
            shareText={shareText(
              'RECEIPT',
              payment.receipt.folio,
              documents.companyName,
              formatMoney(BigInt(payment.amount)),
            )}
            phone={documents.customerPhone}
          />
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Sin recibo</p>
        )
      ) : null}
      {payment.refunds.length > 0 ? (
        <ul className="mt-2 grid gap-2 border-l-2 border-border pl-3">
          {payment.refunds.map((refund) => (
            <li key={refund.id}>
              <p
                className={`text-sm [overflow-wrap:anywhere] ${refund.status === 'VOIDED' ? 'line-through' : ''}`}
              >
                Devuelto {formatShortDate(refund.refundedOn as LocalDate)} ·{' '}
                {formatMoney(BigInt(refund.amount))} · {refund.reason}
              </p>
              {refund.void ? (
                <p className="text-sm font-semibold text-destructive [overflow-wrap:anywhere]">
                  Devolución anulada el {formatShortDate(refund.void.on as LocalDate)} · Motivo:{' '}
                  {refund.void.reason}
                </p>
              ) : canRefund ? (
                <div className="mt-1">
                  <VoidRefundForm eventId={eventId} refund={refund} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {canReverse && posted ? (
        <div className="mt-2">
          <ReversePaymentForm eventId={eventId} paymentId={payment.id} amount={payment.amount} />
        </div>
      ) : null}
      {canRefund && refundAllowed && posted && BigInt(payment.available) > 0n ? (
        <div className="mt-2">
          <RefundPaymentForm
            eventId={eventId}
            paymentId={payment.id}
            available={payment.available}
            canBackdate={canBackdate}
            today={today}
          />
        </div>
      ) : null}
    </li>
  )
}

export function EventExpensesSection({
  eventId,
  view,
}: {
  eventId: string
  view: EventExpensesView
}) {
  if (view.kind === 'pending') {
    return (
      <section className="mt-8 border-t border-border pt-6">
        <h2 className="text-sm font-semibold">Gastos del evento</h2>
        <p className="mt-2 text-muted-foreground">
          Los gastos se registran cuando la fecha está apartada.
        </p>
      </section>
    )
  }
  return (
    <section className="mt-8 border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Gastos del evento</h2>
        <ExpenseSheet
          venues={[]}
          allowGeneral={false}
          canBackdate={view.canBackdate}
          today={view.today}
          eventId={eventId}
        />
      </div>
      {view.expenses.length === 0 ? (
        <p className="mt-2 text-muted-foreground">Todavía no hay gastos en este evento.</p>
      ) : (
        <ul className={`mt-3 ${listStackClass}`}>
          {view.expenses.map((expense) => {
            const voided = expense.status === 'VOIDED'
            const note = expenseNoteLine(expense.note)
            return (
              <li key={expense.id} className={raisedStackClass}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-semibold [overflow-wrap:anywhere]">{expense.concept}</p>
                  <p className={`whitespace-nowrap tabular-nums ${voided ? 'line-through' : ''}`}>
                    {formatMoney(BigInt(expense.amount))}
                  </p>
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                  {expense.categoryLabel} · {EXPENSE_STATUS_LABEL[expense.status]}
                </p>
                {note ? <p className="mt-0.5 text-sm [overflow-wrap:anywhere]">{note}</p> : null}
                {voided ? null : (
                  <div className="mt-2">
                    <VoidExpenseForm expenseId={expense.id} eventId={eventId} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** §7.2: pagos del evento, registrar abono y anular (P/A). Cada abono muestra su recibo (V4a). */
export function PaymentsTab({
  eventId,
  status,
  money,
  payments,
  documents,
  availability,
  canBackdate,
  canReverse,
  canRefund,
  refundAllowed,
  today,
  eventExpenses,
  requireProof,
  entry,
  reservation,
}: {
  eventId: string
  status: EventStatus
  money: MoneyView
  payments: PaymentView[]
  documents: DocumentsView
  availability: AvailabilityView
  canBackdate: boolean
  canReverse: boolean
  canRefund: boolean
  refundAllowed: boolean
  today: string
  eventExpenses: EventExpensesView | null
  requireProof: boolean
  /** Qué abre «Registrar abono». Por omisión, lo que el servidor permite. */
  entry?: { kind: PaymentEntryKind; hold: HoldEntryProps | null }
  /** Acciones de reserva que ahora viven en esta pestaña. */
  reservation?: ReactNode
}) {
  const [entryOpen, setEntryOpen] = useState(false)
  const kind: PaymentEntryKind = entry?.kind ?? (availability.allowed ? 'register' : 'none')
  const effectiveKind: PaymentEntryKind = kind === 'hold' && !entry?.hold ? 'none' : kind
  const availabilityMessage = availability.allowed ? null : availability.message
  const entryButton =
    effectiveKind === 'none' ? null : <PaymentEntryButton onClick={() => setEntryOpen(true)} />
  // Montado aunque esté cerrado, para que la hoja o el panel ya sepan el ancho al abrir.
  // Va justo debajo del botón: con muchos abonos, el panel no queda fuera de la pantalla.
  const entryPanel =
    effectiveKind === 'none' ? null : (
      <PaymentEntry
        kind={effectiveKind}
        open={entryOpen}
        onOpenChange={setEntryOpen}
        register={{ eventId, status, money, canBackdate, today, requireProof }}
        hold={entry?.hold ?? null}
      />
    )
  const waiting =
    documents.enabled &&
    payments.some((p) => p.receipt?.status === 'PENDING' || p.receipt?.status === 'MISSING')
  const { timedOut, refresh } = useRefreshWhile(waiting)
  return (
    <div>
      {payments.length === 0 ? (
        <>
          {entryPanel}
          {entryOpen ? null : (
            <IllustratedEmpty
              icon={<Wallet className="relative size-12" strokeWidth={1.5} aria-hidden="true" />}
              title="Todavía no hay abonos"
              description={
                effectiveKind === 'hold'
                  ? 'El primer abono aparta la fecha.'
                  : effectiveKind === 'none'
                    ? (availabilityMessage ?? 'Aquí verás cada abono con su recibo.')
                    : 'Aquí verás cada abono con su recibo.'
              }
              {...(entryButton ? { action: entryButton } : {})}
            />
          )}
        </>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Abonos</h2>
            {entryOpen ? null : entryButton}
          </div>
          {entryPanel ? <div className={entryOpen ? 'mb-4' : undefined}>{entryPanel}</div> : null}
          <ul className={listStackClass}>
            {payments.map((payment) => (
              <PaymentItem
                key={payment.id}
                eventId={eventId}
                payment={payment}
                documents={documents}
                canReverse={canReverse}
                canRefund={canRefund}
                refundAllowed={refundAllowed}
                canBackdate={canBackdate}
                today={today}
              />
            ))}
          </ul>
        </>
      )}
      {timedOut ? (
        <p className="mt-2 text-sm">
          El recibo tarda más de lo normal.{' '}
          <Button variant="link" type="button" onClick={refresh}>
            Actualizar
          </Button>
        </p>
      ) : null}
      {effectiveKind === 'none' && payments.length > 0 && availabilityMessage ? (
        <p className="mt-6 text-muted-foreground">{availabilityMessage}</p>
      ) : null}
      {reservation}
      {eventExpenses ? <EventExpensesSection eventId={eventId} view={eventExpenses} /> : null}
    </div>
  )
}
