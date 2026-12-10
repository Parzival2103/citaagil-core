'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { formatMoney } from '@/lib/money'
import { reversePaymentAction } from './actions'
import { SEPARATE_VOID_NOTE } from './guarantee-rules'
import { ConfirmDialog } from '@/components/ui/floating-dialog'
import { useSubmit } from '../../use-submit'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { useToast } from '@/components/toast'

export type ReversePaymentFormProps = { eventId: string; paymentId: string }

export function ReversePaymentForm({
  eventId,
  paymentId,
  amount,
  withGuarantee = false,
}: ReversePaymentFormProps & { amount: string; withGuarantee?: boolean }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit(
    (fd) => reversePaymentAction(eventId, paymentId, fd),
    {
      idempotent: true,
      onSuccess: () => {
        setOpen(false)
        toast('Abono anulado')
      },
    },
  )
  const formatted = formatMoney(BigInt(amount))
  return (
    <>
      <Button
        variant="destructive"
        size="sm"
        type="button"
        aria-label={`Anular abono de ${formatted}`}
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden />
        Anular abono
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Anular abono de ${formatted}`}
        description={`El abono queda en la lista como anulado y el cobrado baja ${formatted}. El estado del evento no cambia.${withGuarantee ? ` ${SEPARATE_VOID_NOTE}` : ''}`}
        confirmLabel="Confirmar anulación"
        pendingLabel="Anulando…"
        cancelLabel="No anular"
        destructive
        pending={pending}
        error={error}
        onSubmit={onSubmit}
      >
        <Field label="Motivo de la anulación" htmlFor="payme-1">
          <input name="reason" required minLength={3} maxLength={500} className={controlClass} />
        </Field>
      </ConfirmDialog>
    </>
  )
}
