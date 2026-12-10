'use client'

import { useState } from 'react'
import type { EventStatus } from '@/generated/prisma/enums'
import { formatMoney, parseMoney } from '@/lib/money'
import { FormError } from '@/components/ui/form-alert'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/toast'
import { useSubmit } from '../../use-submit'
import type { PaymentMethodName } from '@/modules/payments/domain/review'
import { registerPaymentAction } from './actions'
import { PaymentFields } from './payment-fields'
import type { MoneyView } from './payments-tab'

export type RegisterEntryProps = {
  eventId: string
  status: EventStatus
  money: MoneyView
  canBackdate: boolean
  today: string
  requireProof: boolean
  allowGuarantee?: boolean | undefined
}

/** Importe escrito en centavos, o 0 si todavía no es un importe válido (solo para la vista previa). */
function typedCents(text: string): bigint {
  try {
    const cents = parseMoney(text)
    return cents > 0n ? cents : 0n
  } catch {
    return 0n
  }
}

export function RegisterPaymentForm({
  eventId,
  status,
  money,
  canBackdate,
  today,
  requireProof,
  allowGuarantee = false,
  inPanel = false,
  onDone,
}: RegisterEntryProps & {
  /** Dentro del panel el título y la línea superior los pone el panel. */
  inPanel?: boolean
  onDone?: () => void
}) {
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethodName>('CASH')
  const { onSubmit, pending, error } = useSubmit((fd) => registerPaymentAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => {
      setAmount('')
      toast('Abono registrado')
      onDone?.()
    },
  })
  const typed = typedCents(amount)
  // Starter cobra cualquier método al momento y no confirma el evento por anticipo.
  const counts = !requireProof || method === 'CASH'
  const collectedAfter = BigInt(money.collected) + typed
  const exigible = BigInt(money.exigible)
  const pendingAfter = exigible > collectedAfter ? exigible - collectedAfter : 0n
  const creditAfter = collectedAfter > exigible ? collectedAfter - exigible : 0n
  const confirms =
    requireProof &&
    counts &&
    status === 'HOLD' &&
    typed > 0n &&
    money.minDeposit !== null &&
    collectedAfter >= BigInt(money.minDeposit)
  return (
    <form
      onSubmit={onSubmit}
      className={inPanel ? 'grid gap-3' : 'mt-6 grid max-w-md gap-3 border-t border-border pt-4'}
    >
      {inPanel ? null : <h2 className="text-sm font-semibold">Registrar abono</h2>}
      <PaymentFields
        amount={amount}
        onAmountChange={setAmount}
        onMethodChange={(next) => setMethod(next)}
        canBackdate={canBackdate}
        today={today}
        requireProof={requireProof}
        allowGuarantee={allowGuarantee}
      />
      {counts ? (
        <p aria-live="polite">
          Saldo después de este abono: pendiente {formatMoney(pendingAfter)} · a favor{' '}
          {formatMoney(creditAfter)}
        </p>
      ) : (
        <div aria-live="polite" className="grid gap-1">
          <p className="font-semibold">
            Este abono quedará «En revisión»: no cuenta como cobrado ni confirma el evento hasta que
            un administrador lo acepte.
          </p>
          <p className="text-sm">
            Si se acepta, el saldo queda: pendiente {formatMoney(pendingAfter)} · a favor{' '}
            {formatMoney(creditAfter)}
          </p>
        </div>
      )}
      {confirms ? (
        <p className="font-semibold">Con este abono el evento queda confirmado.</p>
      ) : null}
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? 'Registrando…' : 'Registrar abono'}
      </Button>
    </form>
  )
}
