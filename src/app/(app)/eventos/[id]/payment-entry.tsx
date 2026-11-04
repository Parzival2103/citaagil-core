'use client'

import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { InlineOrSheet } from '@/components/ui/inline-or-sheet'
import { useToast } from '@/components/toast'
import type { PaymentEntryKind } from './payment-entry-kind'
import { RegisterPaymentForm, type RegisterEntryProps } from './register-payment-form'
import { HoldForm, type HoldEntryProps } from './scheduling-actions'

export function PaymentEntryButton({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="outline" onClick={onClick}>
      <Plus className="size-4" aria-hidden="true" />
      Registrar abono
    </Button>
  )
}

/**
 * El botón abre el formulario en el mismo lugar en escritorio y como hoja en el teléfono.
 * El servidor vuelve a validar si se puede abonar o apartar.
 */
export function PaymentEntry({
  kind,
  open,
  onOpenChange,
  register,
  hold,
}: {
  kind: Exclude<PaymentEntryKind, 'none'>
  open: boolean
  onOpenChange: (open: boolean) => void
  register: RegisterEntryProps
  hold: HoldEntryProps | null
}) {
  const toast = useToast()
  const title = kind === 'hold' ? 'Apartar y registrar abono' : 'Registrar abono'

  return (
    <InlineOrSheet open={open} onOpenChange={onOpenChange} title={title}>
      {kind === 'register' ? (
        <RegisterPaymentForm {...register} inPanel onDone={() => onOpenChange(false)} />
      ) : hold ? (
        <HoldForm
          {...hold}
          defaultWithPayment
          onDone={() => {
            onOpenChange(false)
            toast('Fecha apartada')
          }}
        />
      ) : null}
    </InlineOrSheet>
  )
}
