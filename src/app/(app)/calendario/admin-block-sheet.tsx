'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { sheetFrame } from '@/components/calendar/day-sheet'
import { TimeRangeFields } from '@/components/scheduling/time-range-fields'
import { formatLongDate } from '@/lib/calendar-format'
import { submitWithoutReset } from '../submit-without-reset'
import { adminBlockAction } from './actions'

const fieldClass = 'min-h-11 w-full border border-border bg-card px-2.5 text-base'
const closeLink =
  'inline-flex min-h-11 items-center font-semibold text-primary-on-page focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

type BlockVenue = { id: string; name: string; occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE' }

/** Bloqueo administrativo (P/A). `venues` llega sin salones SHIFTS (no admitidos en V2). */
export function AdminBlockSheet({
  closeHref,
  date,
  venues,
  defaultVenueId,
}: {
  closeHref: string
  date: string
  venues: BlockVenue[]
  defaultVenueId: string
}) {
  const [state, action, pending] = useActionState(adminBlockAction, null)
  const [venueId, setVenueId] = useState(defaultVenueId)
  const selected = venues.find((v) => v.id === venueId) ?? venues[0]

  if (state?.ok) {
    return (
      <aside role="dialog" aria-labelledby="bloqueo-titulo" className={sheetFrame}>
        <Link href={closeHref} className={closeLink}>
          Cerrar
        </Link>
        <h2 id="bloqueo-titulo" className="text-xl font-semibold">
          Fecha bloqueada
        </h2>
        <p className="mt-2 break-words">
          {formatLongDate(date)} queda bloqueada en {selected?.name ?? 'el salón'}.
        </p>
      </aside>
    )
  }

  return (
    <aside role="dialog" aria-labelledby="bloqueo-titulo" className={sheetFrame}>
      <Link href={closeHref} className={closeLink}>
        Cerrar
      </Link>
      <h2 id="bloqueo-titulo" className="text-xl font-semibold">
        Bloquear fecha
      </h2>
      <p className="mt-1">{formatLongDate(date)}</p>
      {!selected ? (
        <p className="mt-3 text-muted-foreground">
          Ningún salón admite bloqueos desde la app todavía.
        </p>
      ) : (
        <form onSubmit={submitWithoutReset(action)} className="mt-3 grid gap-3">
          <input type="hidden" name="date" value={date} />
          {venues.length > 1 ? (
            <label className="grid gap-1">
              <span>Salón</span>
              <select
                name="venueId"
                value={selected.id}
                onChange={(e) => setVenueId(e.target.value)}
                className={fieldClass}
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <input type="hidden" name="venueId" value={selected.id} />
          )}
          <label className="grid gap-1">
            <span>Motivo</span>
            <input name="reason" required minLength={3} maxLength={200} className={fieldClass} />
          </label>
          {selected.occupancyMode === 'TIME_RANGE' ? (
            <TimeRangeFields />
          ) : (
            <p className="text-sm text-muted-foreground">Se bloquea el día completo.</p>
          )}
          {state && !state.ok ? (
            <p role="alert" className="text-destructive">
              {state.error.message}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="block min-h-11 w-full bg-primary px-3.5 py-2 text-left font-semibold text-primary-foreground disabled:opacity-100"
          >
            {pending ? 'Bloqueando…' : 'Bloquear fecha'}
          </button>
        </form>
      )}
    </aside>
  )
}
