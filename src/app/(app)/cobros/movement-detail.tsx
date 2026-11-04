'use client'

import Link from 'next/link'
import { RefundPaymentForm } from '@/app/(app)/eventos/[id]/refund-payment-form'
import type { ReversePaymentFormProps } from '@/app/(app)/eventos/[id]/reverse-payment-form'
import { ReversePaymentForm } from '@/app/(app)/eventos/[id]/reverse-payment-form'
import { buttonVariants } from '@/components/ui/button'
import { Sheet } from '@/components/ui/sheet'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { movementLabel } from '@/modules/reports/domain/cash'
import { expenseNoteLine } from './expense-note'
import type { MovementRowView } from './movements-view'
import { VoidExpenseForm } from './void-expense-form'

export type { ReversePaymentFormProps }

export function MovementDetail({
  row,
  registeredByName,
  timeZone,
  open,
  onOpenChange,
  canReverse,
  canVoidExpense,
  canBackdate,
  today,
  paymentAmount,
  paymentAvailable,
}: {
  row: MovementRowView | null
  registeredByName: string | null
  timeZone: string
  open: boolean
  onOpenChange: (open: boolean) => void
  canReverse: boolean
  canVoidExpense: boolean
  canBackdate: boolean
  today: string
  paymentAmount: string | null
  paymentAvailable: string | null
}) {
  if (!row) return null

  const effectiveDay = instantToLocal(new Date(row.effectiveAt), timeZone).date
  const recordedDay = instantToLocal(new Date(row.recordedAt), timeZone).date
  const signedAmount = BigInt(row.signedAmount)
  const sign = signedAmount >= 0n ? '+' : '−'
  const abs = signedAmount < 0n ? -signedAmount : signedAmount
  const isPostedPayment = row.source === 'PAYMENT' && row.factStatus === 'POSTED'
  const isPostedExpense = row.source === 'EXPENSE' && row.factStatus === 'POSTED'
  const note = row.source === 'EXPENSE' ? expenseNoteLine(row.note) : null

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={movementLabel({
        source: row.source,
        category: row.category,
        beneficiaryName: row.beneficiaryName,
      })}
    >
      <dl className="grid gap-2 text-sm">
        {registeredByName ? (
          <div>
            <dt className="text-muted-foreground">Registrado por</dt>
            <dd className="font-medium">{registeredByName}</dd>
          </div>
        ) : null}
        {row.reviewLine ? (
          <div>
            <dt className="text-muted-foreground">Revisión</dt>
            <dd className="font-medium">{row.reviewLine}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-muted-foreground">Fecha efectiva</dt>
          <dd>{formatLongDate(effectiveDay as LocalDate)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Capturado el</dt>
          <dd>{formatLongDate(recordedDay as LocalDate)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Método</dt>
          <dd>{PAYMENT_METHOD_LABEL[row.method]}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Importe</dt>
          <dd className="font-semibold tabular-nums">
            {sign}
            {formatMoney(abs)}
          </dd>
        </div>
        {row.concept ? (
          <div>
            <dt className="text-muted-foreground">Concepto</dt>
            <dd className="[overflow-wrap:anywhere]">{row.concept}</dd>
          </div>
        ) : null}
        {note ? (
          <div>
            <dt className="text-muted-foreground">Nota</dt>
            <dd className="[overflow-wrap:anywhere]">{note}</dd>
          </div>
        ) : null}
      </dl>

      {row.eventId ? (
        <p className="mt-4">
          <Link href={`/eventos/${row.eventId}`} className={buttonVariants({ variant: 'outline' })}>
            Ver evento
          </Link>
        </p>
      ) : null}

      {canReverse && isPostedPayment && row.eventId && paymentAmount ? (
        <div className="mt-4 grid gap-2">
          <ReversePaymentForm
            eventId={row.eventId}
            paymentId={row.sourceId}
            amount={paymentAmount}
          />
          {paymentAvailable && BigInt(paymentAvailable) > 0n ? (
            <RefundPaymentForm
              eventId={row.eventId}
              paymentId={row.sourceId}
              available={paymentAvailable}
              canBackdate={canBackdate}
              today={today}
            />
          ) : null}
        </div>
      ) : null}

      {canVoidExpense && isPostedExpense ? (
        <div className="mt-4">
          <VoidExpenseForm
            expenseId={row.sourceId}
            {...(row.eventId ? { eventId: row.eventId } : {})}
          />
        </div>
      ) : null}
    </Sheet>
  )
}
