'use client'

import { useState } from 'react'
import { Undo2 } from 'lucide-react'
import { MoneyField } from '@/components/money-field'
import { formatMoney } from '@/lib/money'
import { registerRefundAction } from './actions'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../../use-submit'
import { Button } from '@/components/ui/button'
import { PopoverOrSheet } from '@/components/ui/popover-or-sheet'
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
  return (
    <PopoverOrSheet
      open={open}
      onOpenChange={setOpen}
      title="Devolver dinero de este abono"
      locked={pending}
      trigger={
        <Button
          variant="outline"
          size="sm"
          type="button"
          aria-label="Devolución parcial de este abono"
        >
          <Undo2 aria-hidden />
          Devolución parcial
        </Button>
      }
    >
      <form onSubmit={onSubmit} className="grid gap-2">
        <p className="text-sm">
          Disponible para devolver: {availableFormatted}. El cobrado baja lo que devuelvas; el
          estado del evento no cambia.
        </p>
        <Field label="Importe a devolver" htmlFor="payme-2">
          <MoneyField name="amount" required placeholder="0.00" />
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
    </PopoverOrSheet>
  )
}
