'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { Section } from '@/components/ui/section'
import { changeSellerAction } from './actions'
import type { EventDetail, SellerOption } from './event-types'
import { CancelForm } from './scheduling-actions'

const CANCELLABLE = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED']
/** §4.3: mismo tramo que `SELLER_CHANGE_STATUSES` en el servicio. No se ofrece fuera de él. */
const SELLER_CHANGEABLE = ['DRAFT', 'QUOTED', 'HOLD', 'CONFIRMED']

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
 * Riel de acciones de la reserva (derecha en `lg`, debajo de las pestañas en móvil). Una sola
 * instancia: no hay hoja ni copia oculta (decisión 13). No se pinta si ninguna acción aplica.
 */
export function EventActions({
  event,
  canManage,
  sellers,
  maxCharge,
}: {
  event: EventDetail
  canManage: boolean
  sellers: SellerOption[]
  maxCharge: string
}) {
  const showSeller = canManage && SELLER_CHANGEABLE.includes(event.status)
  const showCancel = canManage && CANCELLABLE.includes(event.status)
  if (!showSeller && !showCancel) return null
  return (
    <Section id="acciones-reserva" title="Acciones de la reserva">
      <div className="grid gap-6">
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
