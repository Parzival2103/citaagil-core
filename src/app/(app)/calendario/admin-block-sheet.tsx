'use client'

import { useActionState, useState } from 'react'
import { panelFrame } from '@/components/calendar/day-sheet'
import { PanelHeader } from '@/components/calendar/panel-header'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { TimeRangeFields } from '@/components/scheduling/time-range-fields'
import { formatLongDate } from '@/lib/calendar-format'
import { submitWithoutReset } from '../submit-without-reset'
import { adminBlockAction } from './actions'
import { withSubmitFailure } from '@/app/(app)/submit-failure'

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
  const [state, action, pending] = useActionState(withSubmitFailure(adminBlockAction), null)
  const [venueId, setVenueId] = useState(defaultVenueId)
  const selected = venues.find((v) => v.id === venueId) ?? venues[0]

  if (state?.ok) {
    return (
      <aside role="dialog" aria-labelledby="bloqueo-titulo" className={panelFrame}>
        <PanelHeader titleId="bloqueo-titulo" title="Fecha bloqueada" closeHref={closeHref} />
        <p className="mt-2 [overflow-wrap:anywhere]">
          {formatLongDate(date)} queda bloqueada en {selected?.name ?? 'el salón'}.
        </p>
      </aside>
    )
  }

  return (
    <aside role="dialog" aria-labelledby="bloqueo-titulo" className={panelFrame}>
      <PanelHeader titleId="bloqueo-titulo" title="Bloquear fecha" closeHref={closeHref} />
      <p className="mt-1">{formatLongDate(date)}</p>
      {!selected ? (
        <p className="mt-3 text-muted-foreground">
          Ningún salón admite bloqueos desde la app todavía.
        </p>
      ) : (
        <form onSubmit={submitWithoutReset(action)} className="mt-3 grid gap-3">
          <input type="hidden" name="date" value={date} />
          {venues.length > 1 ? (
            <Field label="Salón" htmlFor="bloqueo-salon">
              <select
                name="venueId"
                value={selected.id}
                onChange={(e) => setVenueId(e.target.value)}
                className={controlClass}
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <input type="hidden" name="venueId" value={selected.id} />
          )}
          <Field label="Motivo" htmlFor="bloqueo-motivo">
            <input name="reason" required minLength={3} maxLength={200} className={controlClass} />
          </Field>
          {selected.occupancyMode === 'TIME_RANGE' ? (
            <TimeRangeFields />
          ) : (
            <p className="text-sm text-muted-foreground">Se bloquea el día completo.</p>
          )}
          <FormError message={state && !state.ok ? state.error.message : null} />
          <Button type="submit" loading={pending} className="w-full justify-start">
            {pending ? 'Bloqueando…' : 'Bloquear fecha'}
          </Button>
        </form>
      )}
    </aside>
  )
}
