'use client'

import { useEffect, useRef, useState } from 'react'
import { MoneyField } from '@/components/money-field'
import { Field, controlClass } from '@/components/ui/field'
import { formatMoney, parseMoney } from '@/lib/money'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { requiresProof, type PaymentMethodName } from '@/modules/payments/domain/review'
import { paymentFieldName } from '../../payment-form'
import { ProofField } from './proof-field'

type FieldName = 'amount' | 'method' | 'paidOn' | 'reference' | 'note' | 'guaranteeAmount'

function cents(text: string): bigint {
  try {
    return parseMoney(text)
  } catch {
    return 0n
  }
}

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
  allowGuarantee = false,
  idPrefix = 'payme',
  noun = 'el abono',
}: {
  prefix?: '' | 'pay'
  amount: string
  onAmountChange: (value: string) => void
  onMethodChange?: (method: PaymentMethodName) => void
  canBackdate: boolean
  today: string
  /** Starter cobra sin comprobante; Plus y Max lo piden en transferencia y depósito. */
  requireProof?: boolean
  /** La casilla para recibir la garantía de daños junto con el abono (D-38). */
  allowGuarantee?: boolean | undefined
  /** Distingue los ids cuando hay dos formularios en la misma pantalla. */
  idPrefix?: string
  noun?: 'el abono' | 'la garantía'
}) {
  const name = (field: FieldName) => paymentFieldName(prefix, field)
  const [method, setMethod] = useState<PaymentMethodName>('CASH')
  const select = useRef<HTMLSelectElement>(null)
  const [withGuarantee, setWithGuarantee] = useState(false)
  const [guarantee, setGuarantee] = useState('')

  // `form.reset()` (tras un éxito) deja el `<select>` en Efectivo: el estado lo sigue.
  useEffect(() => {
    const form = select.current?.form
    if (!form) return
    const reset = () => {
      setMethod('CASH')
      onMethodChange?.('CASH')
      setWithGuarantee(false)
      setGuarantee('')
    }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [onMethodChange])

  return (
    <>
      <Field label="Importe" htmlFor={`${idPrefix}-1`}>
        <MoneyField
          name={name('amount')}
          required
          placeholder="0.00"
          value={amount}
          onValueChange={onAmountChange}
        />
      </Field>
      {allowGuarantee ? (
        <>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={withGuarantee}
              onChange={(e) => setWithGuarantee(e.target.checked)}
              className="size-5"
            />
            <span>Incluye garantía de daños</span>
          </label>
          {withGuarantee ? (
            <>
              <Field label="Importe de la garantía" htmlFor={`${idPrefix}-guarantee`}>
                <MoneyField
                  name={name('guaranteeAmount')}
                  required
                  placeholder="0.00"
                  value={guarantee}
                  onValueChange={setGuarantee}
                />
              </Field>
              <p className="font-semibold tabular-nums" aria-live="polite">
                Total que entrega: {formatMoney(cents(amount) + cents(guarantee))}
              </p>
            </>
          ) : null}
        </>
      ) : null}
      <Field label="Método" htmlFor={`${idPrefix}-2`}>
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
          <span className="text-sm text-muted-foreground">Déjala vacía si {noun} es de hoy.</span>
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">Fecha efectiva: hoy.</p>
      )}
      <Field label="Referencia (opcional)" htmlFor={`${idPrefix}-3`}>
        <input
          name={name('reference')}
          maxLength={120}
          autoComplete="off"
          className={controlClass}
        />
      </Field>
      <Field label="Nota (opcional)" htmlFor={`${idPrefix}-4`}>
        <input name={name('note')} maxLength={500} autoComplete="off" className={controlClass} />
      </Field>
    </>
  )
}
