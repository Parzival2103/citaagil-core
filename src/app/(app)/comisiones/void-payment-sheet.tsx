'use client'

import { useState } from 'react'
import { voidCommissionPaymentAction } from '@/app/(app)/comisiones/actions'
import { useSubmit } from '@/app/(app)/use-submit'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormAlert } from '@/components/ui/form-alert'
import { Sheet } from '@/components/ui/sheet'

export function VoidPaymentSheet({
  paymentId,
  label,
}: {
  paymentId: string
  label: string
}) {
  const [open, setOpen] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const { onSubmit, pending, error } = useSubmit(voidCommissionPaymentAction, {
    onSuccess: () => setOpen(false),
  })

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="shrink-0 border-[var(--danger)] text-[var(--danger)] hover:bg-[color-mix(in_oklab,var(--danger)_8%,transparent)]"
        onClick={() => {
        setIdempotencyKey(crypto.randomUUID())
        setOpen(true)
      }}>
        Anular
      </Button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (next) setIdempotencyKey(crypto.randomUUID())
          setOpen(next)
        }}
        title="Anular pago de comisión"
      >
        <p className="text-sm text-muted-foreground">{label}</p>
        <form onSubmit={onSubmit} className="mt-3 grid gap-3">
          <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
          <input type="hidden" name="paymentId" value={paymentId} />
          <Field label="Motivo" htmlFor="void-reason">
            <textarea
              id="void-reason"
              name="reason"
              rows={3}
              required
              className={controlClass}
            />
          </Field>
          <FormAlert tone="error" message={error} />
          <Button type="submit" variant="destructive" disabled={pending}>
            {pending ? 'Anulando…' : 'Anular pago'}
          </Button>
        </form>
      </Sheet>
    </>
  )
}
