'use client'

import { useState } from 'react'
import { MoneyField } from '@/components/money-field'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { CircleCheck, Percent, Settings2, UserRoundCog } from 'lucide-react'
import { adjustCommissionAction, changeSellerAction } from './actions'
import { useSubmit } from '../../use-submit'
import { CANCELLABLE, SELLER_CHANGEABLE } from './event-action-rules'
import { ActionHeader, TabSection, actionCardClass } from './detail-section'
import type { EventDetail, SellerOption } from './event-types'
import { CancelForm, CompleteForm, RescheduleForm, type VenueOption } from './scheduling-actions'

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
    <form onSubmit={onSubmit} className={actionCardClass}>
      <ActionHeader
        icon={Percent}
        title="Ajustar comisión"
        description="Corrige el saldo de comisión con un motivo."
      />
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
        <MoneyField
          id="ajuste-importe"
          name="amount"
          required
          allowNegative
          placeholder="0.00 o -0.00"
        />
      </Field>
      <Field label="Motivo" htmlFor="ajuste-motivo">
        <input
          id="ajuste-motivo"
          name="reason"
          required
          minLength={3}
          maxLength={500}
          className={controlClass}
        />
      </Field>
      <FormError message={error} />
      <Button type="submit" loading={pending} className="w-fit">
        {pending ? null : <Percent aria-hidden />}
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
      className={actionCardClass}
    >
      <ActionHeader
        icon={UserRoundCog}
        title="Cambiar vendedor"
        description="El motivo queda en el historial del evento."
      />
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
        {pending ? null : <UserRoundCog aria-hidden />}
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
  venues,
  today,
  canComplete,
}: {
  event: EventDetail
  canManage: boolean
  sellers: SellerOption[]
  maxCharge: string
  commissionAdjust: { beneficiaries: readonly { id: string; name: string }[] } | null
  venues: VenueOption[]
  today: string
  canComplete: boolean
}) {
  const showReschedule = canManage && (event.status === 'HOLD' || event.status === 'CONFIRMED')
  const showComplete = canManage && event.status === 'CONFIRMED'
  const showSeller = canManage && SELLER_CHANGEABLE.includes(event.status)
  const showCancel = canManage && CANCELLABLE.includes(event.status)
  const showCommission = commissionAdjust !== null && commissionAdjust.beneficiaries.length > 0
  if (!showReschedule && !showComplete && !showSeller && !showCancel && !showCommission) return null
  const reschedulable = venues.filter((v) => v.occupancyMode !== 'SHIFTS')
  return (
    <TabSection id="acciones-reserva" icon={Settings2} title="Acciones de la reserva">
      <div className="grid gap-3">
        {showReschedule ? (
          <RescheduleForm
            event={{
              id: event.id,
              status: event.status,
              eventDate: event.eventDate,
              venueId: event.venue.id,
              occupancyMode: event.venue.occupancyMode,
              startLocal: event.startLocal,
              endLocal: event.endLocal,
              endsNextDay: event.endsNextDay,
            }}
            venues={reschedulable}
            today={today}
          />
        ) : null}
        {showComplete ? (
          canComplete ? (
            <CompleteForm eventId={event.id} />
          ) : (
            <div className={actionCardClass}>
              <ActionHeader
                icon={CircleCheck}
                tone="muted"
                title="Evento realizado"
                description="Podrás marcarlo como realizado cuando termine la ocupación del salón."
              />
            </div>
          )
        ) : null}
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
    </TabSection>
  )
}
