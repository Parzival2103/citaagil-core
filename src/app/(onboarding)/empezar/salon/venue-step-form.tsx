'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { saveVenueStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'

type Shift = { name: string; start: string; end: string; endsNextDay: boolean }
type Venue = {
  name: string
  capacity: number
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  shifts: Shift[]
  bufferBeforeMin: number
  bufferAfterMin: number
}

const MODES = [
  { value: 'FULL_DAY', label: 'Día completo' },
  { value: 'TIME_RANGE', label: 'Por horario' },
  { value: 'SHIFTS', label: 'Por turnos' },
] as const

export function VenueStepForm({ backHref, venue }: { backHref: string | null; venue: Venue }) {
  const [state, action, pending] = useActionState(saveVenueStepAction, null)
  const [mode, setMode] = useState(venue.occupancyMode)
  const [shifts, setShifts] = useState<Shift[]>(
    venue.shifts.length ? venue.shifts : [{ name: '', start: '14:00', end: '22:00', endsNextDay: false }],
  )
  const error = state && !state.ok ? state.error : null
  const fieldError = (field: string) => (error?.field === field ? error.message : null)

  return (
    <form action={action} className="grid gap-5">
      <Field label="Nombre del salón" htmlFor="name" error={fieldError('name')}>
        <input name="name" defaultValue={venue.name} className={controlClass} />
      </Field>
      <Field label="Capacidad (personas)" htmlFor="capacity" error={fieldError('capacity')}>
        <input name="capacity" type="number" inputMode="numeric" min={0} defaultValue={venue.capacity} className={controlClass} />
      </Field>
      <Field label="Cómo se renta" htmlFor="occupancyMode" error={fieldError('occupancyMode')}>
        <select
          name="occupancyMode"
          value={mode}
          onChange={(event) => setMode(event.target.value as Venue['occupancyMode'])}
          className={controlClass}
        >
          {MODES.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </Field>

      {mode === 'SHIFTS' ? (
        <fieldset className="grid gap-3">
          <legend className="text-sm font-medium">Turnos</legend>
          {shifts.map((shift, i) => (
            <div key={i} className="grid gap-2 rounded-card bg-muted/40 p-3">
              <Field label={`Nombre del turno ${i + 1}`} htmlFor={`shiftName-${i}`}>
                <input name="shiftName" defaultValue={shift.name} className={controlClass} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Inicio" htmlFor={`shiftStart-${i}`}>
                  <input name="shiftStart" type="time" defaultValue={shift.start} className={controlClass} />
                </Field>
                <Field label="Fin" htmlFor={`shiftEnd-${i}`}>
                  <input name="shiftEnd" type="time" defaultValue={shift.end} className={controlClass} />
                </Field>
              </div>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" name="shiftNext" value={i} defaultChecked={shift.endsNextDay} className="size-5" />
                Termina al día siguiente
              </label>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() => setShifts([...shifts, { name: '', start: '14:00', end: '22:00', endsNextDay: false }])}
          >
            Agregar turno
          </Button>
          {fieldError('shifts') ? <p className="text-sm text-destructive">{fieldError('shifts')}</p> : null}
        </fieldset>
      ) : null}

      <details className="rounded-card border border-border px-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">
          Montaje y limpieza
        </summary>
        <div className="grid gap-3 pb-3">
          <Field label="Montaje (min antes)" htmlFor="bufferBeforeMin" error={fieldError('bufferBeforeMin')}>
            <input name="bufferBeforeMin" type="number" inputMode="numeric" min={0} defaultValue={venue.bufferBeforeMin} className={controlClass} />
          </Field>
          <Field label="Limpieza (min después)" htmlFor="bufferAfterMin" error={fieldError('bufferAfterMin')}>
            <input name="bufferAfterMin" type="number" inputMode="numeric" min={0} defaultValue={venue.bufferAfterMin} className={controlClass} />
          </Field>
        </div>
      </details>

      <FormError message={error && !error.field ? error.message : null} />
      <WizardFooter backHref={backHref}>
        <Button type="submit" loading={pending} className="min-w-32">
          {pending ? 'Guardando…' : 'Continuar'}
        </Button>
      </WizardFooter>
    </form>
  )
}
