'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { DuplicateMatches } from '../duplicate-matches'
import { fieldClass, primaryButton } from '../eventos/[id]/form-styles'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../use-submit'
import { usePhoneMatches } from '../use-phone-matches'
import { scheduleAppointmentAction } from './actions'

type Option = { id: string; name: string }

export function AppointmentForm(props: {
  customer: { id: string; name: string; phone: string } | null
  venues: Option[]
  sellers: (Option & { hasPhone: boolean })[] | null
  selfId: string
  selfHasPhone: boolean
  defaultDate: string
  defaultDurationMin: number
}) {
  const router = useRouter()
  const canManage = props.sellers !== null
  const [customer, setCustomer] = useState(props.customer)
  const [phone, setPhone] = useState('')
  const [sellerId, setSellerId] = useState(props.selfId)
  const [overlap, setOverlap] = useState(false)
  const { matches } = usePhoneMatches(customer ? '' : phone)
  const { onSubmit, pending, error, clearError } = useSubmit(
    async (fd) => {
      const r = await scheduleAppointmentAction(fd)
      if (r.ok) router.push(`/citas/${r.data.appointmentId}`)
      else setOverlap(r.error.code === 'APPOINTMENT_OVERLAP')
      return r
    },
    { idempotent: true },
  )
  // Al cambiar hora, duración o vendedor el aviso de encimado ya no aplica: se va con su error.
  const clearOverlap = () => {
    if (!overlap) return
    setOverlap(false)
    clearError()
  }
  const sellerHasPhone = canManage
    ? (props.sellers!.find((s) => s.id === sellerId)?.hasPhone ?? false)
    : props.selfHasPhone

  return (
    <form onSubmit={onSubmit} className="grid max-w-xl gap-3">
      {customer ? (
        <div className="grid gap-1">
          <input type="hidden" name="customerId" value={customer.id} />
          <p className="font-semibold" style={{ overflowWrap: 'anywhere' }}>
            Cliente: {customer.name}
          </p>
          <p className="text-sm text-muted-foreground">{customer.phone}</p>
          {props.customer ? null : (
            <button
              type="button"
              className="min-h-11 w-fit px-2 underline"
              onClick={() => setCustomer(null)}
            >
              Elegir otro cliente
            </button>
          )}
        </div>
      ) : (
        <fieldset className="grid gap-2">
          <legend className="font-semibold">Cliente</legend>
          <label className="grid gap-1">
            <span>Nombre</span>
            <input
              name="customerName"
              required
              minLength={2}
              maxLength={120}
              className={fieldClass}
            />
          </label>
          <label className="grid gap-1">
            <span>Teléfono</span>
            <input
              name="customerPhone"
              required
              inputMode="numeric"
              pattern="\d{10}"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              className={fieldClass}
            />
          </label>
          {matches.length > 0 ? (
            <DuplicateMatches
              matches={matches}
              live
              renderAction={(m) => (
                <button
                  type="button"
                  className="min-h-11 border border-border px-3"
                  onClick={() => setCustomer({ id: m.id, name: m.name, phone: m.phone })}
                >
                  Usar este cliente
                </button>
              )}
            />
          ) : null}
        </fieldset>
      )}

      <label className="grid gap-1">
        <span>Tipo</span>
        <select name="kind" defaultValue="VISIT" className={fieldClass}>
          <option value="VISIT">Visita</option>
          <option value="CALL">Llamada</option>
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1">
          <span>Fecha</span>
          <input
            type="date"
            name="date"
            required
            defaultValue={props.defaultDate}
            onChange={clearOverlap}
            className={fieldClass}
          />
        </label>
        <label className="grid gap-1">
          <span>Hora</span>
          <input type="time" name="time" required onChange={clearOverlap} className={fieldClass} />
        </label>
        <label className="grid gap-1">
          <span>Duración (minutos)</span>
          <input
            type="number"
            name="durationMin"
            min={15}
            max={480}
            step={5}
            defaultValue={props.defaultDurationMin}
            onChange={clearOverlap}
            className={fieldClass}
          />
        </label>
      </div>
      <label className="grid gap-1">
        <span>Salón</span>
        <select name="venueId" defaultValue="" className={fieldClass}>
          <option value="">Sin salón</option>
          {props.venues.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </label>
      {canManage ? (
        <label className="grid gap-1">
          <span>Vendedor</span>
          <select
            name="sellerId"
            value={sellerId}
            onChange={(e) => {
              setSellerId(e.target.value)
              clearOverlap()
            }}
            className={fieldClass}
          >
            {props.sellers!.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {sellerHasPhone ? null : (
        <p className="text-sm" role="status">
          No recibirá avisos por WhatsApp: el vendedor no tiene teléfono registrado.
        </p>
      )}
      <label className="grid gap-1">
        <span>Fecha de interés</span>
        <input type="date" name="interestDate" className={fieldClass} />
      </label>
      <label className="grid gap-1">
        <span>Notas</span>
        <textarea name="notes" maxLength={2000} rows={3} className={`${fieldClass} py-2`} />
      </label>

      <FormError message={error} />
      {overlap && canManage ? (
        <label className="grid gap-1">
          <span>Motivo para encimar</span>
          <input
            name="overlapOverrideReason"
            required
            minLength={3}
            maxLength={500}
            className={fieldClass}
          />
        </label>
      ) : null}
      {overlap && !canManage ? (
        <p className="text-sm">Elige otra hora: el vendedor ya tiene una cita en ese horario.</p>
      ) : null}
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Agendando…' : overlap && canManage ? 'Agendar de todos modos' : 'Agendar cita'}
      </button>
    </form>
  )
}
