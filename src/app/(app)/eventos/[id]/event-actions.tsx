'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { Section } from '@/components/ui/section'
import { adjustCommissionAction, changeSellerAction } from './actions'
import { useSubmit } from '../../use-submit'
import { CANCELLABLE, SELLER_CHANGEABLE, TERMINAL } from './event-action-rules'
import type { EventDetail, SellerOption } from './event-types'
import { CancelForm } from './scheduling-actions'

function AdjustCommissionForm({
  eventId,
  beneficiaries,
  defaultBeneficiaryId,
}: {
  eventId: string
  beneficiaries: readonly { id: string; name: string }[]
  defaultBeneficiaryId: string
}) {
  const { onSubmit, pending, error } = useSubmit((fd) => adjustCommissionAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form onSubmit={onSubmit} className="grid gap-3">
      <h3 className="font-semibold">Ajustar comisión</h3>
      <Field label="Beneficiario" htmlFor="ajuste-beneficiario">
        <select
          id="ajuste-beneficiario"
          name="beneficiaryUserId"
          defaultValue={defaultBeneficiaryId}
          required
          className={controlClass}
        >
          {beneficiaries.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Importe" htmlFor="ajuste-importe">
        <input
          id="ajuste-importe"
          name="amount"
          type="text"
          inputMode="decimal"
          required
          placeholder="0.00 o -0.00"
          className={controlClass}
        />
      </Field>
      <Field label="Motivo" htmlFor="ajuste-motivo">
        <input id="ajuste-motivo" name="reason" required minLength={3} maxLength={500} className={controlClass} />
      </Field>
      <FormError message={error} />
      <Button type="submit" loading={pending} className="w-fit">
        {pending ? 'Guardando…' : 'Registrar ajuste'}
      </Button>
    </form>
  )
}

function ChangeSellerForm({
  eventId,
  sellers,
  currentSellerId,
}: {
  eventId: string
  sellers: SellerOption[]
  currentSellerId: string
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      action={async (fd) => {
        setPending(true)
        setError(null)
        const result = await changeSellerAction(eventId, fd)
        setPending(false)
        if (!result.ok) setError(result.error.message)
      }}
      className="grid gap-3"
    >
      <h3 className="font-semibold">Cambiar vendedor</h3>
      <Field label="Vendedor" htmlFor="cambio-vendedor">
        <select name="sellerId" defaultValue={currentSellerId} className={controlClass}>
          {sellers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Motivo" htmlFor="cambio-vendedor-motivo">
        <input name="reason" required className={controlClass} />
      </Field>
      <FormError message={error} />
      <Button type="submit" loading={pending} className="w-fit">
        {pending ? 'Guardando…' : 'Cambiar vendedor'}
      </Button>
    </form>
  )
}

/**
 * Panel de la pestaña «Acciones» (solo P/A). Una sola instancia: no hay hoja ni copia oculta.
 * No se pinta si ninguna acción aplica.
 */
export function EventActions({
  event,
  canManage,
  sellers,
  maxCharge,
  commissionAdjust,
}: {
  event: EventDetail
  canManage: boolean
  sellers: SellerOption[]
  maxCharge: string
  commissionAdjust: { beneficiaries: readonly { id: string; name: string }[] } | null
}) {
  const showSeller = canManage && SELLER_CHANGEABLE.includes(event.status)
  const showCancel = canManage && CANCELLABLE.includes(event.status)
  const showCommission =
    commissionAdjust !== null &&
    commissionAdjust.beneficiaries.length > 0 &&
    !TERMINAL.includes(event.status)
  if (!showSeller && !showCancel && !showCommission) return null
  return (
    <Section id="acciones-reserva" title="Acciones de la reserva">
      <div className="grid gap-6">
        {showCommission ? (
          <AdjustCommissionForm
            eventId={event.id}
            beneficiaries={commissionAdjust!.beneficiaries}
            defaultBeneficiaryId={event.seller.id}
          />
        ) : null}
        {showSeller ? (
          <ChangeSellerForm
            key={event.seller.id}
            eventId={event.id}
            sellers={sellers}
            currentSellerId={event.seller.id}
          />
        ) : null}
        {showCancel ? <CancelForm eventId={event.id} maxCharge={maxCharge} /> : null}
      </div>
    </Section>
  )
}
