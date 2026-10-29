'use client'

import { useState } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatShortDate } from '@/lib/calendar-format'
import { formatMoney, parseMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { shareText } from '@/modules/documents/domain/share'
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/modules/payments/domain/labels'
import type { PaymentMethodName, PaymentStatusName } from '@/modules/payments/domain/review'
import { registerPaymentAction, voidRefundAction } from './actions'
import { PaymentFields } from './payment-fields'
import { ReceiptChip, type DocumentsView, type ReceiptView } from './receipt-chip'
import { FormError } from '@/components/ui/form-alert'
import { useToast } from '@/components/toast'
import { useSubmit } from '../../use-submit'
import { useRefreshWhile } from './use-refresh-while'
import { Button } from '@/components/ui/button'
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

/** Importe escrito en centavos, o 0 si todavía no es un importe válido (solo para la vista previa). */
function typedCents(text: string): bigint {
  try {
    const cents = parseMoney(text)
    return cents > 0n ? cents : 0n
  } catch {
    return 0n
  }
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

function RegisterPaymentForm({
  eventId,
  status,
  money,
  canBackdate,
  today,
  requireProof,
}: {
  eventId: string
  status: EventStatus
  money: MoneyView
  canBackdate: boolean
  today: string
  requireProof: boolean
}) {
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethodName>('CASH')
  const { onSubmit, pending, error } = useSubmit((fd) => registerPaymentAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => {
      setAmount('')
      toast('Abono registrado')
    },
  })
  const typed = typedCents(amount)
  // Starter cobra cualquier método al momento y no confirma el evento por anticipo.
  const counts = !requireProof || method === 'CASH'
  const collectedAfter = BigInt(money.collected) + typed
  const exigible = BigInt(money.exigible)
  const pendingAfter = exigible > collectedAfter ? exigible - collectedAfter : 0n
  const creditAfter = collectedAfter > exigible ? collectedAfter - exigible : 0n
  const confirms =
    requireProof &&
    counts &&
    status === 'HOLD' &&
    typed > 0n &&
    money.minDeposit !== null &&
    collectedAfter >= BigInt(money.minDeposit)
  return (
    <form onSubmit={onSubmit} className="mt-6 grid max-w-md gap-3 border-t border-border pt-4">
      <h2 className="text-sm font-semibold">Registrar abono</h2>
      <PaymentFields
        amount={amount}
        onAmountChange={setAmount}
        onMethodChange={setMethod}
        canBackdate={canBackdate}
        today={today}
        requireProof={requireProof}
      />
      {counts ? (
        <p aria-live="polite">
          Saldo después de este abono: pendiente {formatMoney(pendingAfter)} · a favor{' '}
          {formatMoney(creditAfter)}
        </p>
      ) : (
        <div aria-live="polite" className="grid gap-1">
          <p className="font-semibold">
            Este abono quedará «En revisión»: no cuenta como cobrado ni confirma el evento hasta que
            un administrador lo acepte.
          </p>
          <p className="text-sm">
            Si se acepta, el saldo queda: pendiente {formatMoney(pendingAfter)} · a favor{' '}
            {formatMoney(creditAfter)}
          </p>
        </div>
      )}
      {confirms ? (
        <p className="font-semibold">Con este abono el evento queda confirmado.</p>
      ) : null}
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? 'Registrando…' : 'Registrar abono'}
      </Button>
    </form>
  )
}

export function EventExpensesSection({ eventId, view }: { eventId: string; view: EventExpensesView }) {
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
}) {
  const waiting =
    documents.enabled &&
    payments.some((p) => p.receipt?.status === 'PENDING' || p.receipt?.status === 'MISSING')
  const { timedOut, refresh } = useRefreshWhile(waiting)
  return (
    <div>
      {payments.length === 0 ? (
        <p className="text-muted-foreground">Todavía no hay abonos.</p>
      ) : (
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
      )}
      {timedOut ? (
        <p className="mt-2 text-sm">
          El recibo tarda más de lo normal.{' '}
          <Button variant="link" type="button" onClick={refresh}>
            Actualizar
          </Button>
        </p>
      ) : null}
      {availability.allowed ? (
        <RegisterPaymentForm
          eventId={eventId}
          status={status}
          money={money}
          canBackdate={canBackdate}
          today={today}
          requireProof={requireProof}
        />
      ) : (
        <p className="mt-6 text-muted-foreground">{availability.message}</p>
      )}
      {eventExpenses ? <EventExpensesSection eventId={eventId} view={eventExpenses} /> : null}
    </div>
  )
}
