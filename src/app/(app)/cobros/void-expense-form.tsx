'use client'

import { useId, useState } from 'react'
import { voidExpenseAction } from '@/app/(app)/cobros/expense-actions'
import { useSubmit } from '@/app/(app)/use-submit'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'

/** Anular un gasto vigente con motivo. Con `eventId`, la acción también refresca ese evento. */
export function VoidExpenseForm({
  expenseId,
  eventId,
}: {
  expenseId: string
  eventId?: string
}) {
  const [open, setOpen] = useState(false)
  const reasonId = useId()
  const { onSubmit, pending, error } = useSubmit(
    (fd) => {
      if (eventId) fd.set('eventId', eventId)
      return voidExpenseAction(expenseId, fd)
    },
    {
      idempotent: true,
      onSuccess: () => setOpen(false),
    },
  )
  if (!open) {
    return (
      <Button variant="destructive" type="button" onClick={() => setOpen(true)}>
        Anular gasto
      </Button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2 border border-destructive p-3">
      <p className="font-semibold">Anular gasto</p>
      <Field label="Motivo de la anulación" htmlFor={reasonId}>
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
