'use client'

import { useActionState, useState } from 'react'
import { ChevronRight, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { saveVenueStepAction } from './actions'
import { WizardFooter } from '../wizard-footer'
import { useFieldErrors } from '../use-field-errors'
import { withSubmitFailure } from '@/app/(app)/submit-failure'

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
  const [state, action, pending] = useActionState(withSubmitFailure(saveVenueStepAction), null)
  const [mode, setMode] = useState(venue.occupancyMode)
  const [shifts, setShifts] = useState<Shift[]>(
    venue.shifts.length
      ? venue.shifts
      : [{ name: '', start: '14:00', end: '22:00', endsNextDay: false }],
  )
  const error = state && !state.ok ? state.error : null
  const { fieldError, onInput } = useFieldErrors(error)
  // El paso pide lo mínimo: un salón nuevo nace en día completo. El modo solo se muestra si
  // el salón ya venía configurado de otra forma (se edita en Configuración).
  const simple = venue.occupancyMode === 'FULL_DAY'
  // En día completo el montaje y la limpieza no cuentan (CAL-RN-09): no se piden. Los minutos que
  // el salón ya tenga se reenvían ocultos para que guardar el paso no los pise con 0.
  const showBuffers = mode !== 'FULL_DAY'

  const montaje = (
    <details className="group self-start rounded-control border-[1.5px] border-border-control bg-card">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
        </span>
        <span className="flex-1">Montaje y limpieza</span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
        />
      </summary>
      <div className="grid gap-3 px-3 pb-3 md:grid-cols-2">
        <Field
          label="Montaje (min antes)"
          htmlFor="bufferBeforeMin"
          error={fieldError('bufferBeforeMin')}
        >
          <input
            name="bufferBeforeMin"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={venue.bufferBeforeMin}
            className={controlClass}
          />
        </Field>
        <Field
          label="Limpieza (min después)"
          htmlFor="bufferAfterMin"
          error={fieldError('bufferAfterMin')}
        >
          <input
            name="bufferAfterMin"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={venue.bufferAfterMin}
            className={controlClass}
          />
        </Field>
      </div>
    </details>
  )

  return (
    <form
      action={action}
      onReset={(event) => event.preventDefault()}
      onInput={onInput}
      onChange={onInput}
      className="flex flex-1 flex-col gap-5"
    >
      <div className="grid gap-5 md:grid-cols-2 md:items-start">
        <Field label="Nombre del salón" htmlFor="name" error={fieldError('name')}>
          <input
            name="name"
            defaultValue={venue.name}
            placeholder="Ej. Villa Novena Sur"
            className={controlClass}
          />
        </Field>
        <Field label="Capacidad (personas)" htmlFor="capacity" error={fieldError('capacity')}>
          <input
            name="capacity"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={venue.capacity}
            className={controlClass}
          />
        </Field>

        {simple ? <input type="hidden" name="occupancyMode" value="FULL_DAY" /> : null}

        {simple ? null : (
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
        )}

        {showBuffers ? (
          montaje
        ) : (
          <>
            <input type="hidden" name="bufferBeforeMin" value={venue.bufferBeforeMin} />
            <input type="hidden" name="bufferAfterMin" value={venue.bufferAfterMin} />
          </>
        )}

        {!simple && mode === 'SHIFTS' ? (
          <fieldset data-field="shifts" className="grid gap-3 md:col-span-2">
            <legend className="text-sm font-medium">Turnos</legend>
            <div className="grid gap-3 md:grid-cols-2">
              {shifts.map((shift, i) => (
                <div key={i} className="grid gap-3 rounded-control bg-muted/40 p-3">
                  <Field label={`Nombre del turno ${i + 1}`} htmlFor={`shiftName-${i}`}>
                    <input name="shiftName" defaultValue={shift.name} className={controlClass} />
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Inicio" htmlFor={`shiftStart-${i}`}>
                      <input
                        name="shiftStart"
                        type="time"
                        defaultValue={shift.start}
                        className={controlClass}
                      />
                    </Field>
                    <Field label="Fin" htmlFor={`shiftEnd-${i}`}>
                      <input
                        name="shiftEnd"
                        type="time"
                        defaultValue={shift.end}
                        className={controlClass}
                      />
                    </Field>
                  </div>
                  <label className="flex min-h-11 items-center gap-3">
                    <input
                      type="checkbox"
                      name="shiftNext"
                      value={i}
                      defaultChecked={shift.endsNextDay}
                      className="size-5"
                    />
                    Termina al día siguiente
                  </label>
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full border-dashed"
              onClick={() =>
                setShifts([
                  ...shifts,
                  { name: '', start: '14:00', end: '22:00', endsNextDay: false },
                ])
              }
            >
              Agregar turno
            </Button>
            {fieldError('shifts') ? (
              <p className="text-sm text-destructive">{fieldError('shifts')}</p>
            ) : null}
          </fieldset>
        ) : null}
      </div>

      <FormError message={error && !error.field ? error.message : null} />
      <WizardFooter backHref={backHref}>
        <Button type="submit" loading={pending} className="min-w-32">
          {pending ? 'Guardando…' : 'Continuar'}
        </Button>
      </WizardFooter>
    </form>
  )
}
