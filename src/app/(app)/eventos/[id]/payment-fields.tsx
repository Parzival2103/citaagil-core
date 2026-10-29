'use client'

import { useEffect, useRef, useState } from 'react'
import { Field, controlClass } from '@/components/ui/field'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { requiresProof, type PaymentMethodName } from '@/modules/payments/domain/review'
import { paymentFieldName } from '../../payment-form'
import { ProofField } from './proof-field'

type FieldName = 'amount' | 'method' | 'paidOn' | 'reference' | 'note'

/**
 * Campos de un abono (§7.2). Los usan "Registrar abono" y los formularios combinados de Apartar y
 * Extender (`prefix = 'pay'`). El importe es controlado para mostrar el saldo resultante, y el método
 * también: con Transferencia y «Depósito u otro» aparece el comprobante (D-27) y el formulario avisa
 * al padre (`onMethodChange`) para que diga que el abono quedará «En revisión».
 */
export function PaymentFields({
  prefix = '',
  amount,
  onAmountChange,
  onMethodChange,
  canBackdate,
  today,
  requireProof = true,
}: {
  prefix?: '' | 'pay'
  amount: string
  onAmountChange: (value: string) => void
  onMethodChange?: (method: PaymentMethodName) => void
  canBackdate: boolean
  today: string
  /** Starter cobra sin comprobante; Plus y Max lo piden en transferencia y depósito. */
  requireProof?: boolean
}) {
  const name = (field: FieldName) => paymentFieldName(prefix, field)
  const [method, setMethod] = useState<PaymentMethodName>('CASH')
  const select = useRef<HTMLSelectElement>(null)

  // `form.reset()` (tras un éxito) deja el `<select>` en Efectivo: el estado lo sigue.
  useEffect(() => {
    const form = select.current?.form
    if (!form) return
    const reset = () => {
      setMethod('CASH')
      onMethodChange?.('CASH')
    }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [onMethodChange])

  return (
    <>
      <Field label="Importe" htmlFor="payme-1">
        <input
          name={name('amount')}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required
          placeholder="0.00"
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          className={controlClass}
        />
      </Field>
      <Field label="Método" htmlFor="payme-2">
        <select
          ref={select}
          name={name('method')}
          value={method}
          onChange={(e) => {
            const next = e.target.value as PaymentMethodName
            setMethod(next)
            onMethodChange?.(next)
          }}
          className={controlClass}
        >
          <option value="CASH">{PAYMENT_METHOD_LABEL.CASH}</option>
          <option value="TRANSFER">{PAYMENT_METHOD_LABEL.TRANSFER}</option>
          <option value="OTHER">{PAYMENT_METHOD_LABEL.OTHER}</option>
        </select>
      </Field>
      {requireProof && requiresProof(method) ? <ProofField prefix={prefix} /> : null}
      {canBackdate ? (
        <label className="grid gap-1">
          <span>Fecha efectiva</span>
          <input name={name('paidOn')} type="date" max={today} className={controlClass} />
          <span className="text-sm text-muted-foreground">Déjala vacía si el abono es de hoy.</span>
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">Fecha efectiva: hoy.</p>
      )}
      <Field label="Referencia (opcional)" htmlFor="payme-3">
        <input
          name={name('reference')}
          maxLength={120}
          autoComplete="off"
          className={controlClass}
        />
      </Field>
      <Field label="Nota (opcional)" htmlFor="payme-4">
        <input name={name('note')} maxLength={500} autoComplete="off" className={controlClass} />
      </Field>
    </>
  )
}
