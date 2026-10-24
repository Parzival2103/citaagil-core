'use client'

import { useState } from 'react'
import { formatMoney } from '@/lib/money'
import { registerRefundAction } from './actions'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../../use-submit'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'

export type RefundPaymentFormProps = { eventId: string; paymentId: string }

export function RefundPaymentForm({
  eventId,
  paymentId,
  available,
  canBackdate,
  today,
}: RefundPaymentFormProps & {
  available: string
  canBackdate: boolean
  today: string
}) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit(
    (fd) => registerRefundAction(eventId, paymentId, fd),
    { idempotent: true, onSuccess: () => setOpen(false) },
  )
  const availableFormatted = formatMoney(BigInt(available))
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
        Disponible para devolver: {availableFormatted}. El cobrado baja lo que devuelvas; el estado del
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
