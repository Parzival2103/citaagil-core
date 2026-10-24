'use client'

import { useState } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatShortDate } from '@/lib/calendar-format'
import { formatMoney, parseMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { shareText } from '@/modules/documents/domain/share'
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/modules/payments/domain/labels'
import type { PaymentMethodName, PaymentStatusName } from '@/modules/payments/domain/review'
import {
  registerPaymentAction,
  registerRefundAction,
  reversePaymentAction,
  voidRefundAction,
} from './actions'
import { PaymentFields } from './payment-fields'
import { ReceiptChip, type DocumentsView, type ReceiptView } from './receipt-chip'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../../use-submit'
import { useRefreshWhile } from './use-refresh-while'
import { Button } from '@/components/ui/button'
import { listStackClass, raisedStackClass } from '@/components/ui/surface'
import { Field, controlClass } from '@/components/ui/field'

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
  available: string
  refunds: RefundView[]
  receipt: ReceiptView | null
}

export type AvailabilityView = { allowed: true } | { allowed: false; message: string }

/** Importe escrito en centavos, o 0 si todavía no es un importe válido (solo para la vista previa). */
function typedCents(text: string): bigint {
  try {
    const cents = parseMoney(text)
    return cents > 0n ? cents : 0n
  } catch {
    return 0n
  }
}

function ReverseForm({ eventId, payment }: { eventId: string; payment: PaymentView }) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit(
    (fd) => reversePaymentAction(eventId, payment.id, fd),
    { idempotent: true, onSuccess: () => setOpen(false) },
  )
  const amount = formatMoney(BigInt(payment.amount))
  if (!open) {
    return (
      <Button variant="destructive" type="button" onClick={() => setOpen(true)}>
        Anular abono de {amount}
      </Button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2 border border-destructive p-3">
      <p className="font-semibold">Anular abono de {amount}</p>
      <p className="text-sm">
        El abono queda en la lista como anulado y el cobrado baja {amount}. El estado del evento no
        cambia.
      </p>
      <Field label="Motivo de la anulación" htmlFor="payme-1">
        <input name="reason" required minLength={3} maxLength={500} className={controlClass} />
      </Field>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <Button variant="destructive" loading={pending} type="submit">
          {pending ? 'Anulando…' : 'Confirmar anulación'}
        </Button>
        <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
          No anular
        </Button>
      </div>
    </form>
  )
}

function RefundForm({
  eventId,
  payment,
  canBackdate,
  today,
}: {
  eventId: string
  payment: PaymentView
  canBackdate: boolean
  today: string
}) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit(
    (fd) => registerRefundAction(eventId, payment.id, fd),
    { idempotent: true, onSuccess: () => setOpen(false) },
  )
  const available = formatMoney(BigInt(payment.available))
  if (!open) {
    return (
      <Button variant="outline" type="button" onClick={() => setOpen(true)}>
        Devolver de este abono
      </Button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2 border border-border p-3">
      <p className="font-semibold">Devolver dinero de este abono</p>
      <p className="text-sm">
        Disponible para devolver: {available}. El cobrado baja lo que devuelvas; el estado del
        evento no cambia.
      </p>
      <Field label="Importe a devolver" htmlFor="payme-2">
        <input
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          required
          placeholder="0.00"
          className={controlClass}
        />
      </Field>
      <Field label="Método de la devolución" htmlFor="payme-3">
        <select name="method" defaultValue="CASH" className={controlClass}>
          <option value="CASH">Efectivo</option>
          <option value="TRANSFER">Transferencia</option>
          <option value="OTHER">Depósito u otro</option>
        </select>
      </Field>
      {canBackdate ? (
        <label className="grid gap-1">
          <span>Fecha efectiva de la devolución</span>
          <input name="refundedOn" type="date" max={today} className={controlClass} />
          <span className="text-sm text-muted-foreground">
            Déjala vacía si la devolución es de hoy.
          </span>
        </label>
      ) : null}
      <Field label="Motivo de la devolución" htmlFor="payme-4">
        <input name="reason" required minLength={3} maxLength={500} className={controlClass} />
      </Field>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <Button loading={pending} type="submit">
          {pending ? 'Devolviendo…' : 'Confirmar devolución'}
        </Button>
        <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
          No devolver
        </Button>
      </div>
    </form>
  )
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
        <a
          href={`/api/payment-proofs/${payment.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex min-h-11 items-center font-semibold text-primary-on-page underline-offset-4 hover:underline"
        >
          Ver comprobante
        </a>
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
          <ReverseForm eventId={eventId} payment={payment} />
        </div>
      ) : null}
      {canRefund && refundAllowed && posted && BigInt(payment.available) > 0n ? (
        <div className="mt-2">
          <RefundForm eventId={eventId} payment={payment} canBackdate={canBackdate} today={today} />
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
}: {
  eventId: string
  status: EventStatus
  money: MoneyView
  canBackdate: boolean
  today: string
}) {
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethodName>('CASH')
  const { onSubmit, pending, error } = useSubmit((fd) => registerPaymentAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => setAmount(''),
  })
  const typed = typedCents(amount)
  const counts = method === 'CASH'
  const collectedAfter = BigInt(money.collected) + typed
  const exigible = BigInt(money.exigible)
  const pendingAfter = exigible > collectedAfter ? exigible - collectedAfter : 0n
  const creditAfter = collectedAfter > exigible ? collectedAfter - exigible : 0n
  const confirms =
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
        />
      ) : (
        <p className="mt-6 text-muted-foreground">{availability.message}</p>
      )}
    </div>
  )
}
