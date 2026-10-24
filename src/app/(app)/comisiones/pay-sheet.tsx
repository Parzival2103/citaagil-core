'use client'

import { useState } from 'react'
import { payCommissionAction } from '@/app/(app)/comisiones/actions'
import { useSubmit } from '@/app/(app)/use-submit'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormAlert } from '@/components/ui/form-alert'
import { Sheet } from '@/components/ui/sheet'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'

const METHODS = Object.keys(PAYMENT_METHOD_LABEL) as (keyof typeof PAYMENT_METHOD_LABEL)[]

export function PaySheet({
  beneficiaryUserId,
  beneficiaryName,
  defaultAmount,
  canBackdate,
  today,
}: {
  beneficiaryUserId: string
  beneficiaryName: string
  defaultAmount: string
  canBackdate: boolean
  today: string
}) {
  const [open, setOpen] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const { onSubmit, pending, error } = useSubmit(payCommissionAction, {
    onSuccess: () => setOpen(false),
  })

  function openSheet(): void {
    setIdempotencyKey(crypto.randomUUID())
    setOpen(true)
  }

  return (
    <>
      <Button type="button" onClick={openSheet}>
        Pagar
      </Button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (next) setIdempotencyKey(crypto.randomUUID())
          setOpen(next)
        }}
        title={`Pagar comisión a ${beneficiaryName}`}
      >
        <form onSubmit={onSubmit} className="grid gap-3">
          <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
          <input type="hidden" name="beneficiaryUserId" value={beneficiaryUserId} />
          <Field label="Importe" htmlFor="pay-amount">
            <input
              id="pay-amount"
              name="amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              defaultValue={defaultAmount}
              className={controlClass}
            />
          </Field>
          <Field label="Método" htmlFor="pay-method">
            <select id="pay-method" name="method" required className={controlClass} defaultValue="CASH">
              {METHODS.map((key) => (
                <option key={key} value={key}>
                  {PAYMENT_METHOD_LABEL[key]}
                </option>
              ))}
            </select>
          </Field>
          {canBackdate ? (
            <Field label="Fecha de pago (opcional)" htmlFor="pay-date">
              <input
                id="pay-date"
                name="paidOn"
                type="date"
                max={today}
                className={controlClass}
              />
            </Field>
          ) : null}
          <Field label="Nota (opcional)" htmlFor="pay-note">
            <textarea id="pay-note" name="note" rows={2} className={controlClass} />
          </Field>
          <FormAlert tone="error" message={error} />
          <Button type="submit" disabled={pending}>
            {pending ? 'Registrando…' : 'Registrar pago'}
          </Button>
        </form>
      </Sheet>
    </>
  )
}
