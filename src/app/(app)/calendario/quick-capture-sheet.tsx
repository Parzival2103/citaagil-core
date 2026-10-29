'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import type { DuplicateMatch } from '@/modules/customers/queries'
import { panelFrame } from '@/components/calendar/day-sheet'
import { PanelHeader } from '@/components/calendar/panel-header'
import { Button, buttonVariants } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { PhoneField } from '@/components/phone-field'
import { samePhone } from '@/lib/phone-mx'
import { useToast, withToast } from '@/components/toast'
import { FormError } from '@/components/ui/form-alert'
import { cn } from 'cn'
import { DuplicateMatches } from '../duplicate-matches'
import { usePhoneMatches } from '../use-phone-matches'
import { createDraftAction } from './actions'

export function QuickCaptureSheet({
  closeHref,
  date,
  today,
  venues,
  showVenueField,
  defaultVenueId,
  blockHref,
}: {
  closeHref: string
  date: string
  /** Hoy en la zona de la empresa: el servidor no registra días anteriores (Hallazgo 22). */
  today: string
  venues: { id: string; name: string }[]
  showVenueField: boolean
  defaultVenueId: string
  blockHref: string | null
}) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(createDraftAction, toast, (r) =>
      r.ok && r.data.kind === 'created' ? 'Guardado como borrador' : null,
    ),
    null,
  )
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)
  const live = usePhoneMatches(phone)

  // «Guardado como borrador» sale en el aviso flotante; la hoja queda con el paso siguiente.
  if (state?.ok && state.data.kind === 'created') {
    return (
      <aside role="dialog" aria-labelledby="reserva-titulo" className={panelFrame}>
        <PanelHeader titleId="reserva-titulo" title="Nueva reserva" closeHref={closeHref} />
        <p className="mt-2">La fecha no está apartada.</p>
        <Link
          href={`/eventos/${state.data.eventId}`}
          className={cn(buttonVariants(), 'mt-4 w-fit')}
        >
          Completar
        </Link>
      </aside>
    )
  }

  const duplicate = state?.ok && state.data.kind === 'duplicate' ? state.data.matches : null
  const alertPhone =
    duplicate && duplicate.length > 0 && duplicate.every((m) => m.phone === duplicate[0]?.phone)
      ? (duplicate[0]?.phone ?? null)
      : null
  const confirmDuplicate =
    confirmedPhone !== null && samePhone(phone, confirmedPhone) && samePhone(phone, alertPhone)

  // C-7: el aviso del servidor vale solo para el teléfono con que se guardó. Si el usuario lo
  // cambió, manda la sugerencia en vivo del número nuevo.
  const serverMatches =
    duplicate && duplicate.length > 0 && alertPhone !== null && samePhone(phone, alertPhone)
      ? duplicate
      : null

  // Botón de envío del mismo formulario: el FormData lleva `customerId` y no se valida `required`
  // (el nombre no hace falta cuando se elige un cliente existente).
  const renderUseCustomer = (m: DuplicateMatch) => (
    <Button
      type="submit"
      variant="outline"
      name="customerId"
      value={m.id}
      formNoValidate
      disabled={pending}
      aria-label={`Usar este cliente: ${m.name}`}
    >
      Usar este cliente
    </Button>
  )

  return (
    <aside role="dialog" aria-labelledby="reserva-titulo" className={panelFrame}>
      <PanelHeader titleId="reserva-titulo" title="Nueva reserva" closeHref={closeHref} />
      <form action={action} className="mt-3 grid gap-3">
        {/* Primer submit del formulario: Enter guarda el borrador. "Usar este cliente" solo entra al pulsar ese botón. */}
        <button type="submit" hidden disabled={pending}>
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </button>
        <input type="hidden" name="confirmDuplicate" value={confirmDuplicate ? '1' : ''} />
        <Field label="Nombre" htmlFor="reserva-nombre">
          <input
            name="name"
            required
            autoComplete="name"
            className={controlClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Teléfono" htmlFor="reserva-telefono">
          <PhoneField
            name="phone"
            required
            value={phone}
            onValueChange={(next) => {
              setPhone(next)
              if (confirmedPhone !== null && !samePhone(next, confirmedPhone))
                setConfirmedPhone(null)
            }}
          />
        </Field>
        {serverMatches ? (
          <DuplicateMatches matches={serverMatches} live={false} renderAction={renderUseCustomer}>
            <Button
              type="button"
              variant="outline"
              className="mt-2"
              onClick={() => {
                if (alertPhone && samePhone(phone, alertPhone)) setConfirmedPhone(alertPhone)
              }}
            >
              Crear uno nuevo de todos modos
            </Button>
          </DuplicateMatches>
        ) : live.matches.length > 0 ? (
          <DuplicateMatches matches={live.matches} live renderAction={renderUseCustomer} />
        ) : null}
        <Field label="Fecha de interés" htmlFor="reserva-fecha">
          <input
            name="interestDate"
            required
            type="date"
            min={today}
            defaultValue={date}
            className={controlClass}
          />
        </Field>
        {showVenueField ? (
          <Field label="Salón" htmlFor="reserva-salon">
            <select name="venueId" defaultValue={defaultVenueId} className={controlClass}>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Al guardar queda como borrador. La fecha no queda apartada.
        </p>
        <FormError message={state && !state.ok ? state.error.message : null} />
        <Button type="submit" loading={pending} className="w-full justify-start" aria-live="polite">
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </Button>
      </form>
      {blockHref ? (
        <Link href={blockHref} className={cn(buttonVariants({ variant: 'outline' }), 'mt-3 w-fit')}>
          Bloquear esta fecha
        </Link>
      ) : null}
    </aside>
  )
}
