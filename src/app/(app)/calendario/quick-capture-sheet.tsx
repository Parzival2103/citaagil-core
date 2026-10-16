'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import type { DuplicateMatch } from '@/modules/customers/queries'
import { DuplicateMatches } from '../duplicate-matches'
import { usePhoneMatches } from '../use-phone-matches'
import { createDraftAction } from './actions'

const sheetFrame =
  'fixed inset-x-0 bottom-14 z-30 max-h-[70%] overflow-auto border-t border-foreground bg-card p-4 md:static md:inset-auto md:z-auto md:max-h-none md:overflow-visible md:border-t-0 md:border-l md:border-border md:bg-transparent md:p-0 md:pl-5'
const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const primaryButton =
  'block min-h-11 w-full bg-primary px-3.5 py-2 text-left font-semibold whitespace-normal text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-100'
const secondaryButton =
  'inline-flex min-h-11 items-center border border-border bg-card px-3 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-100'

export function QuickCaptureSheet({
  closeHref,
  date,
  venues,
  showVenueField,
  defaultVenueId,
  blockHref,
}: {
  closeHref: string
  date: string
  venues: { id: string; name: string }[]
  showVenueField: boolean
  defaultVenueId: string
  blockHref: string | null
}) {
  const [state, action, pending] = useActionState(createDraftAction, null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [confirmedPhone, setConfirmedPhone] = useState<string | null>(null)
  const live = usePhoneMatches(phone)

  if (state?.ok && state.data.kind === 'created') {
    return (
      <aside role="dialog" aria-labelledby="reserva-titulo" className={sheetFrame}>
        <Link
          href={closeHref}
          className="inline-flex min-h-11 items-center font-semibold text-primary-on-page focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Cerrar
        </Link>
        <h2 id="reserva-titulo" className="text-xl font-semibold">
          Guardado como borrador
        </h2>
        <p className="mt-2">La fecha no está apartada.</p>
        <Link
          href={`/eventos/${state.data.eventId}`}
          className={`${primaryButton} mt-4 inline-flex w-fit`}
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
    confirmedPhone !== null && phone === confirmedPhone && phone === alertPhone

  // C-7: el aviso del servidor vale solo para el teléfono con que se guardó. Si el usuario lo
  // cambió, manda la sugerencia en vivo del número nuevo.
  const serverMatches =
    duplicate && duplicate.length > 0 && alertPhone !== null && phone === alertPhone
      ? duplicate
      : null

  // Botón de envío del mismo formulario: el FormData lleva `customerId` y no se valida `required`
  // (el nombre no hace falta cuando se elige un cliente existente).
  const renderUseCustomer = (m: DuplicateMatch) => (
    <button
      type="submit"
      name="customerId"
      value={m.id}
      formNoValidate
      disabled={pending}
      aria-label={`Usar este cliente: ${m.name}`}
      className={secondaryButton}
    >
      Usar este cliente
    </button>
  )

  return (
    <aside role="dialog" aria-labelledby="reserva-titulo" className={sheetFrame}>
      <Link
        href={closeHref}
        className="inline-flex min-h-11 items-center font-semibold text-primary-on-page focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Cerrar
      </Link>
      <h2 id="reserva-titulo" className="text-xl font-semibold">
        Nueva reserva
      </h2>
      <form action={action} className="mt-3 grid gap-3">
        {/* Primer submit del formulario: Enter guarda el borrador. "Usar este cliente" solo entra al pulsar ese botón. */}
        <button type="submit" hidden disabled={pending}>
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </button>
        <input type="hidden" name="confirmDuplicate" value={confirmDuplicate ? '1' : ''} />
        <label className="grid gap-1">
          <span>Nombre</span>
          <input
            name="name"
            required
            autoComplete="name"
            className={fieldClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="grid gap-1">
          <span>Teléfono</span>
          <input
            name="phone"
            required
            inputMode="tel"
            autoComplete="tel"
            className={fieldClass}
            value={phone}
            onChange={(event) => {
              const next = event.target.value
              setPhone(next)
              if (confirmedPhone !== null && next !== confirmedPhone) setConfirmedPhone(null)
            }}
          />
        </label>
        {serverMatches ? (
          <DuplicateMatches matches={serverMatches} live={false} renderAction={renderUseCustomer}>
            <button
              type="button"
              className="mt-2 inline-flex min-h-11 items-center border border-border bg-card px-3"
              onClick={() => {
                if (alertPhone && phone === alertPhone) setConfirmedPhone(alertPhone)
              }}
            >
              Crear uno nuevo de todos modos
            </button>
          </DuplicateMatches>
        ) : live.matches.length > 0 ? (
          <DuplicateMatches matches={live.matches} live renderAction={renderUseCustomer} />
        ) : null}
        <label className="grid gap-1">
          <span>Fecha de interés</span>
          <input
            name="interestDate"
            required
            type="date"
            defaultValue={date}
            className={fieldClass}
          />
        </label>
        {showVenueField ? (
          <label className="grid gap-1">
            <span>Salón</span>
            <select name="venueId" defaultValue={defaultVenueId} className={fieldClass}>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <p className="text-sm text-muted-foreground">
          Al guardar queda como borrador. La fecha no queda apartada.
        </p>
        {state && !state.ok ? (
          <p role="alert" className="text-destructive">
            {state.error.message}
          </p>
        ) : null}
        <button type="submit" className={primaryButton} disabled={pending} aria-live="polite">
          {pending ? 'Guardando…' : 'Guardar borrador'}
        </button>
      </form>
      {blockHref ? (
        <Link
          href={blockHref}
          className="mt-3 inline-flex min-h-11 items-center border border-border bg-card px-3.5 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Bloquear esta fecha
        </Link>
      ) : null}
    </aside>
  )
}
