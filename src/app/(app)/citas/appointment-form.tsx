'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { hasPhone, NO_PHONE_LABEL } from '@/lib/phone-mx'
import { DuplicateMatches } from '../duplicate-matches'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { PhoneField } from '@/components/phone-field'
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
  /** Hoy en la zona de la empresa: el servidor no agenda días anteriores (Hallazgo 22). */
  today: string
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
    <form onSubmit={onSubmit} className="grid max-w-3xl gap-3">
      {customer ? (
        <div className="grid gap-1">
          <input type="hidden" name="customerId" value={customer.id} />
          <p className="font-semibold [overflow-wrap:anywhere]">Cliente: {customer.name}</p>
          <p className="text-sm text-muted-foreground">
            {hasPhone(customer.phone) ? (
              customer.phone
            ) : (
              <span className="italic">{NO_PHONE_LABEL}</span>
            )}
          </p>
          {props.customer ? null : (
            <Button variant="link" type="button" onClick={() => setCustomer(null)}>
              Elegir otro cliente
            </Button>
          )}
        </div>
      ) : (
        <fieldset className="grid gap-2">
          <legend className="font-semibold">Cliente</legend>
          <Field label="Nombre" htmlFor="alta-1">
            <input
              name="customerName"
              required
              minLength={2}
              maxLength={120}
              className={controlClass}
            />
          </Field>
          <Field label="Teléfono" htmlFor="alta-2">
            <PhoneField name="customerPhone" required value={phone} onValueChange={setPhone} />
          </Field>
          {matches.length > 0 ? (
            <DuplicateMatches
              matches={matches}
              live
              renderAction={(m) => (
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setCustomer({ id: m.id, name: m.name, phone: m.phone })}
                >
                  Usar este cliente
                </Button>
              )}
            />
          ) : null}
        </fieldset>
      )}

      <Field label="Tipo" htmlFor="alta-3">
        <select name="kind" defaultValue="VISIT" className={controlClass}>
          <option value="VISIT">Visita</option>
          <option value="CALL">Llamada</option>
        </select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Fecha" htmlFor="alta-4">
          <input
            type="date"
            name="date"
            required
            min={props.today}
            defaultValue={props.defaultDate}
            onChange={clearOverlap}
            className={controlClass}
          />
        </Field>
        <Field label="Hora" htmlFor="alta-5">
          <input
            type="time"
            name="time"
            required
            onChange={clearOverlap}
            className={controlClass}
          />
        </Field>
        <Field label="Duración (minutos)" htmlFor="alta-6">
          <input
            type="number"
            name="durationMin"
            min={15}
            max={480}
            step={5}
            defaultValue={props.defaultDurationMin}
            onChange={clearOverlap}
            className={controlClass}
          />
        </Field>
      </div>
      <Field label="Salón" htmlFor="alta-7">
        <select name="venueId" defaultValue="" className={controlClass}>
          <option value="">Sin salón</option>
          {props.venues.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </Field>
      {canManage ? (
        <Field label="Vendedor" htmlFor="alta-8">
          <select
            name="sellerId"
            value={sellerId}
            onChange={(e) => {
              setSellerId(e.target.value)
              clearOverlap()
            }}
            className={controlClass}
          >
            {props.sellers!.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      {sellerHasPhone ? null : (
        <p className="text-sm" role="status">
          No recibirá avisos por WhatsApp: el vendedor no tiene teléfono registrado.
        </p>
      )}
      <Field label="Fecha de interés" htmlFor="alta-9">
        <input type="date" name="interestDate" min={props.today} className={controlClass} />
      </Field>
      <Field label="Notas" htmlFor="alta-10">
        <textarea name="notes" maxLength={2000} rows={3} className={`${controlClass} py-2`} />
      </Field>

      <FormError message={error} />
      {overlap && canManage ? (
        <Field label="Motivo para encimar" htmlFor="alta-11">
          <input
            name="overlapOverrideReason"
            required
            minLength={3}
            maxLength={500}
            className={controlClass}
          />
        </Field>
      ) : null}
      {overlap && !canManage ? (
        <p className="text-sm">Elige otra hora: el vendedor ya tiene una cita en ese horario.</p>
      ) : null}
      <Button loading={pending} type="submit">
        {pending ? 'Agendando…' : overlap && canManage ? 'Agendar de todos modos' : 'Agendar cita'}
      </Button>
    </form>
  )
}
