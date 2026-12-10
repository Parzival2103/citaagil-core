'use client'

import { useState, type ReactNode } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatShortDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import type { LocalDate } from '@/lib/time'
import { shareText } from '@/modules/documents/domain/share'
import {
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  paymentStatusDisplay,
} from '@/modules/payments/domain/labels'
import type { PaymentStatusName } from '@/modules/payments/domain/review'
import { voidRefundAction } from './actions'
import { ReceiptChip, type DocumentsView, type ReceiptView } from './receipt-chip'
import { ConfirmDialog } from '@/components/ui/floating-dialog'
import { useSubmit } from '../../use-submit'
import { useRefreshWhile } from './use-refresh-while'
import { Button } from '@/components/ui/button'
import {
  ArrowLeftRight,
  Banknote,
  CalendarDays,
  HandCoins,
  FileText,
  Hash,
  Landmark,
  Paperclip,
  Undo2,
  UserRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { cn } from 'cn'
import { Badge } from '@/components/ui/badge'
import { Callout } from '@/components/ui/callout'
import { IconTile, TabSection, detailCardClass } from './detail-section'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { PaymentEntry, PaymentEntryButton } from './payment-entry'
import type { PaymentEntryKind } from './payment-entry-kind'
import type { HoldEntryProps } from './scheduling-actions'
import { listStackClass } from '@/components/ui/surface'
import { Field, controlClass } from '@/components/ui/field'
import { GuaranteeBlock } from './guarantee-block'
import type { GuaranteeBlockView } from './guarantee-rules'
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
  return (
    <>
      <Button variant="destructive" type="button" onClick={() => setOpen(true)}>
        Anular devolución de {amount}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Anular devolución de ${amount}`}
        description={`Úsalo si la devolución no se hizo: el cobrado vuelve a subir ${amount}.`}
        confirmLabel="Confirmar anulación de la devolución"
        pendingLabel="Anulando…"
        cancelLabel="No anular"
        destructive
        pending={pending}
        error={error}
        onSubmit={onSubmit}
      >
        <Field label="Motivo para anular la devolución" htmlFor="payme-5">
          <input name="reason" required minLength={3} maxLength={500} className={controlClass} />
        </Field>
      </ConfirmDialog>
    </>
  )
}

const METHOD_ICON: Record<PaymentView['method'], LucideIcon> = {
  CASH: Banknote,
  TRANSFER: ArrowLeftRight,
  OTHER: Landmark,
}

const STATUS_TONE = { PENDING_REVIEW: 'warning', REJECTED: 'danger', REVERSED: 'danger' } as const

/** Un dato del abono con su icono: método, fecha, concepto, quién lo registró, referencia. */
function DetailLine({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-muted-foreground">
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="[overflow-wrap:anywhere]">{children}</span>
    </li>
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
  withGuarantee,
}: {
  withGuarantee: boolean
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
  const pendingReview = payment.status === 'PENDING_REVIEW'
  const rejected = payment.status === 'REJECTED'
  const display = paymentStatusDisplay(payment.status)
  const showReverse = canReverse && posted
  const showRefund = canRefund && refundAllowed && posted && BigInt(payment.available) > 0n
  return (
    <li className={cn(detailCardClass, 'grid gap-3 p-inset')}>
      <div className="flex gap-3">
        <IconTile
          icon={METHOD_ICON[payment.method]}
          className={
            payment.status === 'REVERSED'
              ? 'bg-warning/20 text-warning'
              : display.struck
                ? 'bg-muted text-muted-foreground'
                : ''
          }
        />
        <div className="grid min-w-0 flex-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p
              className={cn(
                'text-lg font-semibold whitespace-nowrap tabular-nums',
                display.struck && 'text-muted-foreground line-through',
              )}
            >
              {formatMoney(BigInt(payment.amount))}
            </p>
            {payment.status !== 'POSTED' ? (
              <Badge tone={STATUS_TONE[payment.status]} filled>
                {display.label}
              </Badge>
            ) : null}
          </div>
          <ul className="grid gap-1">
            <DetailLine icon={METHOD_ICON[payment.method]}>
              {PAYMENT_METHOD_LABEL[payment.method]}
            </DetailLine>
            <DetailLine icon={CalendarDays}>
              Pagado el {formatShortDate(payment.paidOn as LocalDate)}
              {payment.recordedOn !== payment.paidOn
                ? ` · Registrado el ${formatShortDate(payment.recordedOn as LocalDate)}`
                : ''}
            </DetailLine>
            {payment.note ? <DetailLine icon={FileText}>{payment.note}</DetailLine> : null}
            <DetailLine icon={UserRound}>Registrado por {payment.registeredByName}</DetailLine>
            {payment.reference ? (
              <DetailLine icon={Hash}>Referencia: {payment.reference}</DetailLine>
            ) : null}
          </ul>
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
              Aceptado el {formatShortDate(payment.review.on as LocalDate)} por{' '}
              {payment.review.byName}
            </p>
          ) : null}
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
              className="inline-flex min-h-11 items-center gap-1.5 justify-self-start font-semibold text-primary-on-page underline-offset-4 hover:underline"
            >
              <Paperclip className="size-4" aria-hidden />
              Ver comprobante
            </ProofViewer>
          ) : null}
        </div>
      </div>
      {documents.enabled ? (
        payment.receipt ? (
          <div>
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
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Sin recibo</p>
        )
      ) : null}
      {payment.refunds.length > 0 ? (
        <ul className="grid gap-2">
          {payment.refunds.map((refund) => (
            <li key={refund.id} className="flex gap-2 rounded-card bg-muted/50 p-3">
              <Undo2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="grid min-w-0 flex-1 gap-1">
                <p
                  className={cn(
                    'text-sm [overflow-wrap:anywhere]',
                    refund.status === 'VOIDED' && 'line-through',
                  )}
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
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {showReverse || showRefund ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          {showRefund ? (
            <RefundPaymentForm
              eventId={eventId}
              paymentId={payment.id}
              available={payment.available}
              canBackdate={canBackdate}
              today={today}
            />
          ) : null}
          {showReverse ? (
            <ReversePaymentForm
              eventId={eventId}
              paymentId={payment.id}
              amount={payment.amount}
              withGuarantee={withGuarantee}
            />
          ) : null}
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
  const action =
    view.kind === 'active' ? (
      <ExpenseSheet
        venues={[]}
        allowGeneral={false}
        canBackdate={view.canBackdate}
        today={view.today}
        eventId={eventId}
      />
    ) : undefined
  return (
    <TabSection id="pagos-gastos" icon={HandCoins} title="Gastos del evento" action={action}>
      {view.kind === 'pending' || view.expenses.length === 0 ? (
        <IllustratedEmpty
          compact
          icon={<HandCoins className="relative size-7" />}
          title="Sin gastos"
          description={
            view.kind === 'pending'
              ? 'Los gastos se registran cuando la fecha está apartada.'
              : 'Todavía no hay gastos en este evento.'
          }
        />
      ) : (
        <ul className={listStackClass}>
          {view.expenses.map((expense) => {
            const voided = expense.status === 'VOIDED'
            const note = expenseNoteLine(expense.note)
            return (
              <li key={expense.id} className={cn(detailCardClass, 'flex gap-3 p-inset')}>
                <IconTile
                  icon={HandCoins}
                  className={voided ? 'bg-muted text-muted-foreground' : ''}
                />
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-semibold [overflow-wrap:anywhere]">{expense.concept}</p>
                    <p
                      className={cn(
                        'font-semibold whitespace-nowrap tabular-nums',
                        voided && 'text-muted-foreground line-through',
                      )}
                    >
                      {formatMoney(BigInt(expense.amount))}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                    {expense.categoryLabel} · {EXPENSE_STATUS_LABEL[expense.status]}
                  </p>
                  {note ? <p className="text-sm [overflow-wrap:anywhere]">{note}</p> : null}
                  {voided ? null : (
                    <div className="mt-1 border-t border-border pt-3">
                      <VoidExpenseForm expenseId={expense.id} eventId={eventId} />
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </TabSection>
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
  guarantee,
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
  guarantee?: { view: GuaranteeBlockView; allowWithPayment: boolean } | undefined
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
        register={{
          eventId,
          status,
          money,
          canBackdate,
          today,
          requireProof,
          allowGuarantee: guarantee?.allowWithPayment ?? false,
        }}
        hold={entry?.hold ?? null}
      />
    )
  const waiting =
    documents.enabled &&
    [...payments, ...(guarantee?.view.rows ?? [])].some(
      (p) => p.receipt?.status === 'PENDING' || p.receipt?.status === 'MISSING',
    )
  // El abono que entró con una garantía todavía viva avisa que anularlo no la toca.
  const withGuarantee = new Set(
    (guarantee?.view.rows ?? [])
      .filter((g) => g.state !== 'REJECTED' && g.state !== 'VOIDED')
      .map((g) => g.paymentId),
  )
  const { timedOut, refresh } = useRefreshWhile(waiting)
  return (
    <div className="grid gap-6">
      <TabSection
        id="pagos-abonos"
        icon={Banknote}
        title="Abonos"
        action={payments.length > 0 && !entryOpen ? entryButton : null}
      >
        {payments.length === 0 ? (
          <>
            {entryPanel}
            {entryOpen ? null : (
              <IllustratedEmpty
                compact
                icon={<Wallet className="relative size-7" aria-hidden="true" />}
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
            {entryPanel ? <div className={entryOpen ? 'mb-1' : undefined}>{entryPanel}</div> : null}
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
                  withGuarantee={withGuarantee.has(payment.id)}
                />
              ))}
            </ul>
          </>
        )}
        {timedOut ? (
          <Callout tone="info" className="flex flex-wrap items-center gap-x-2">
            El recibo tarda más de lo normal.
            <Button variant="link" type="button" onClick={refresh}>
              Actualizar
            </Button>
          </Callout>
        ) : null}
        {effectiveKind === 'none' && payments.length > 0 && availabilityMessage ? (
          <p className="text-muted-foreground">{availabilityMessage}</p>
        ) : null}
      </TabSection>
      {guarantee ? (
        <GuaranteeBlock eventId={eventId} view={guarantee.view} documents={documents} />
      ) : null}
      {reservation}
      {eventExpenses ? <EventExpensesSection eventId={eventId} view={eventExpenses} /> : null}
    </div>
  )
}
