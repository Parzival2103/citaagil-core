'use client'

import { useState } from 'react'
import { MoneyField } from '@/components/money-field'
import { useToast } from '@/components/toast'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { ConfirmDialog } from '@/components/ui/floating-dialog'
import { FormError } from '@/components/ui/form-alert'
import { formatMoney, parseMoney } from '@/lib/money'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import type { PaymentMethodName } from '@/modules/payments/domain/review'
import { useSubmit } from '../../use-submit'
import {
  receiveGuaranteeAction,
  settleGuaranteeAction,
  voidGuaranteeAction,
  voidSettlementAction,
} from './guarantee-actions'
import { SEPARATE_VOID_NOTE } from './guarantee-rules'
import { PaymentFields } from './payment-fields'

export function ReceiveGuaranteeForm({
  eventId,
  canBackdate,
  today,
  requireProof,
  onDone,
}: {
  eventId: string
  canBackdate: boolean
  today: string
  requireProof: boolean
  onDone: () => void
}) {
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethodName>('CASH')
  const { onSubmit, pending, error } = useSubmit((fd) => receiveGuaranteeAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => {
      setAmount('')
      toast('Garantía registrada')
      onDone()
    },
  })
  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <PaymentFields
        idPrefix="guarantee"
        noun="la garantía"
        amount={amount}
        onAmountChange={setAmount}
        onMethodChange={setMethod}
        canBackdate={canBackdate}
        today={today}
        requireProof={requireProof}
      />
      <p className="text-sm" aria-live="polite">
        {requireProof && method !== 'CASH'
          ? 'Quedará «En revisión» hasta que un administrador la acepte.'
          : 'Queda en custodia. No cuenta como cobrado.'}
      </p>
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? 'Registrando…' : 'Registrar garantía'}
      </Button>
    </form>
  )
}

/** Importe escrito en centavos, o 0 si todavía no es válido (solo para la vista previa). */
function typedCents(value: string): bigint {
  try {
    return parseMoney(value)
  } catch {
    return 0n
  }
}

/** Devolver completa o retener una parte: la misma resolución, con o sin importe retenido. */
export function SettleGuaranteeForm({
  eventId,
  guaranteeId,
  amount,
  retain,
  canBackdate,
  today,
}: {
  eventId: string
  guaranteeId: string
  amount: string
  retain: boolean
  canBackdate: boolean
  today: string
}) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [retained, setRetained] = useState('')
  const { onSubmit, pending, error } = useSubmit(
    (fd) => settleGuaranteeAction(eventId, guaranteeId, fd),
    {
      idempotent: true,
      onSuccess: () => {
        setOpen(false)
        setRetained('')
        toast(retain ? 'Retención registrada' : 'Garantía devuelta')
      },
    },
  )
  const total = BigInt(amount)
  const kept = retain ? typedCents(retained) : 0n
  const back = total > kept ? total - kept : 0n
  const label = retain ? 'Retener una parte' : 'Devolver completa'
  return (
    <>
      <Button
        variant={retain ? 'outline' : 'default'}
        size="sm"
        type="button"
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`${label}: garantía de ${formatMoney(total)}`}
        description={`Sale de caja ${formatMoney(back)} · Se queda el salón ${formatMoney(kept)}`}
        confirmLabel={retain ? 'Confirmar retención' : 'Confirmar devolución'}
        pendingLabel="Guardando…"
        cancelLabel="Todavía no"
        pending={pending}
        error={error}
        onSubmit={onSubmit}
      >
        {retain ? (
          <>
            <Field label="Importe que se retiene" htmlFor="guarantee-retained">
              <MoneyField
                name="retained"
                required
                placeholder="0.00"
                value={retained}
                onValueChange={setRetained}
              />
            </Field>
            <Field label="Motivo de la retención" htmlFor="guarantee-reason">
              <input
                name="reason"
                required
                minLength={3}
                maxLength={500}
                className={controlClass}
              />
            </Field>
          </>
        ) : (
          <input type="hidden" name="retained" value="0" />
        )}
        {back > 0n ? (
          <Field label="Método de la devolución" htmlFor="guarantee-method">
            <select name="method" defaultValue="CASH" className={controlClass}>
              <option value="CASH">{PAYMENT_METHOD_LABEL.CASH}</option>
              <option value="TRANSFER">{PAYMENT_METHOD_LABEL.TRANSFER}</option>
              <option value="OTHER">{PAYMENT_METHOD_LABEL.OTHER}</option>
            </select>
          </Field>
        ) : null}
        {canBackdate ? (
          <Field label="Fecha (vacía si es hoy)" htmlFor="guarantee-date">
            <input name="settledOn" type="date" max={today} className={controlClass} />
          </Field>
        ) : null}
      </ConfirmDialog>
    </>
  )
}

function ReasonDialog({
  trigger,
  title,
  description,
  success,
  run,
}: {
  trigger: string
  title: string
  description: string
  success: string
  run: (fd: FormData) => ReturnType<typeof voidSettlementAction>
}) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit(run, {
    idempotent: true,
    onSuccess: () => {
      setOpen(false)
      toast(success)
    },
  })
  return (
    <>
      <Button variant="destructive" size="sm" type="button" onClick={() => setOpen(true)}>
        {trigger}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel="Confirmar anulación"
        pendingLabel="Anulando…"
        cancelLabel="No anular"
        destructive
        pending={pending}
        error={error}
        onSubmit={onSubmit}
      >
        <Field label="Motivo de la anulación" htmlFor="guarantee-void-reason">
          <input name="reason" required minLength={3} maxLength={500} className={controlClass} />
        </Field>
      </ConfirmDialog>
    </>
  )
}

export function VoidGuaranteeForm({
  eventId,
  guaranteeId,
  amount,
  linked,
}: {
  eventId: string
  guaranteeId: string
  amount: string
  linked: boolean
}) {
  const formatted = formatMoney(BigInt(amount))
  return (
    <ReasonDialog
      trigger="Anular"
      title={`Anular garantía de ${formatted}`}
      description={`Úsalo si la garantía se capturó por error: sale de caja ${formatted}.${linked ? ` ${SEPARATE_VOID_NOTE}` : ''}`}
      success="Garantía anulada"
      run={(fd) => voidGuaranteeAction(eventId, guaranteeId, fd)}
    />
  )
}

export function VoidSettlementForm({
  eventId,
  settlementId,
}: {
  eventId: string
  settlementId: string
}) {
  return (
    <ReasonDialog
      trigger="Anular resolución"
      title="Anular la devolución o retención"
      description="La garantía vuelve a quedar en custodia y la devolución registrada regresa a caja."
      success="Resolución anulada"
      run={(fd) => voidSettlementAction(eventId, settlementId, fd)}
    />
  )
}
