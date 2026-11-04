'use client'

import { useState } from 'react'
import { formatMoney } from '@/lib/money'
import { reversePaymentAction } from './actions'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../../use-submit'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'

export type ReversePaymentFormProps = { eventId: string; paymentId: string }

export function ReversePaymentForm({
  eventId,
  paymentId,
  amount,
}: ReversePaymentFormProps & { amount: string }) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit(
    (fd) => reversePaymentAction(eventId, paymentId, fd),
    { idempotent: true, onSuccess: () => setOpen(false) },
  )
  const formatted = formatMoney(BigInt(amount))
  if (!open) {
    return (
      <Button variant="destructive" type="button" onClick={() => setOpen(true)}>
        Anular abono de {formatted}
      </Button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2 border border-destructive p-3">
      <p className="font-semibold">Anular abono de {formatted}</p>
      <p className="text-sm">
        El abono queda en la lista como anulado y el cobrado baja {formatted}. El estado del evento
        no cambia.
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
