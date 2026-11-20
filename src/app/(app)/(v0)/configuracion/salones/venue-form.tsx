'use client'

import { Plus } from 'lucide-react'
import { type ReactNode, type RefObject, useActionState, useId, useRef, useState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { useToast, withToast } from '@/components/toast'
import { FormAlert } from '@/components/ui/form-alert'
import { Sheet } from '@/components/ui/sheet'
import type { Result } from '@/lib/result'
import { SHIFTS_UNSUPPORTED } from '@/modules/scheduling/period'
import { NEW_VENUE_CAPACITY } from '@/modules/venues/schemas'
import { createVenueAction, updateVenueAction } from './actions'
import { ArchiveVenueButton } from './archive-venue-button'

export type VenueShiftRow = {
  name: string
  start: string
  end: string
  endsNextDay: boolean
}

export type VenueFormValues = {
  name: string
  capacity: number
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
  shifts: VenueShiftRow[]
  bufferBeforeMin: number
  bufferAfterMin: number
  depositChoice: 'company' | 'PERCENT' | 'FIXED'
  depositPercent: string
  depositAmount: string
}

const NEW_VENUE_DEFAULTS: VenueFormValues = {
  name: '',
  capacity: NEW_VENUE_CAPACITY,
  occupancyMode: 'FULL_DAY',
  shifts: [],
  bufferBeforeMin: 0,
  bufferAfterMin: 0,
  depositChoice: 'company',
  depositPercent: '',
  depositAmount: '',
}

type ShiftRowState = VenueShiftRow & { id: string }

function newShiftRow(
  row: VenueShiftRow = { name: '', start: '', end: '', endsNextDay: false },
): ShiftRowState {
  return { ...row, id: crypto.randomUUID() }
}

function VenueFormBody({
  idPrefix,
  values,
  state,
  pending,
  submitLabel,
  pendingLabel,
  nameRef,
  wide = false,
}: {
  idPrefix: string
  values: VenueFormValues
  state: Result<unknown> | null
  pending: boolean
  submitLabel: string
  pendingLabel: string
  nameRef?: RefObject<HTMLInputElement | null>
  wide?: boolean
}) {
  const [occupancyMode, setOccupancyMode] = useState(values.occupancyMode)
  const [depositChoice, setDepositChoice] = useState(values.depositChoice)
  const [shifts, setShifts] = useState<ShiftRowState[]>(() =>
    values.shifts.map((row) => newShiftRow(row)),
  )
  const shiftsGroupId = useId()

  function addShift() {
    setShifts((rows) => [...rows, newShiftRow()])
  }

  function removeShift(id: string) {
    setShifts((rows) => rows.filter((row) => row.id !== id))
  }

  function updateShift(id: string, patch: Partial<VenueShiftRow>) {
    setShifts((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  return (
    <div className="grid gap-4">
      <Field label="Nombre" htmlFor={`${idPrefix}-nombre`}>
        <input
          ref={nameRef}
          id={`${idPrefix}-nombre`}
          name="name"
          required
          defaultValue={values.name}
          className={controlClass}
        />
      </Field>
      <Field label="Capacidad (personas)" htmlFor={`${idPrefix}-capacidad`}>
        <input
          id={`${idPrefix}-capacidad`}
          name="capacity"
          type="number"
          min={0}
          defaultValue={values.capacity}
          className={controlClass}
        />
      </Field>
      <Field label="Cómo se renta" htmlFor={`${idPrefix}-modo`}>
        <select
          id={`${idPrefix}-modo`}
          name="occupancyMode"
          className={controlClass}
          value={occupancyMode}
          onChange={(e) => setOccupancyMode(e.target.value as VenueFormValues['occupancyMode'])}
        >
          <option value="FULL_DAY">Día completo</option>
          <option value="TIME_RANGE">Por horario</option>
          <option value="SHIFTS">Por turnos</option>
        </select>
      </Field>

      {occupancyMode === 'SHIFTS' ? (
        <div className="grid gap-3">
          <p className="text-[0.8125rem] text-muted-foreground">{SHIFTS_UNSUPPORTED}</p>
          <div className="grid gap-3" role="group" aria-labelledby={shiftsGroupId}>
            <p id={shiftsGroupId} className="text-sm font-medium">
              Turnos
            </p>
            {shifts.map((row, index) => (
              <div key={row.id} className="grid gap-3 rounded-md border border-border p-3">
                <Field label="Nombre del turno" htmlFor={`${idPrefix}-turno-nombre-${row.id}`}>
                  <input
                    id={`${idPrefix}-turno-nombre-${row.id}`}
                    name="shiftName"
                    required
                    value={row.name}
                    className={controlClass}
                    onChange={(e) => updateShift(row.id, { name: e.target.value })}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Inicio" htmlFor={`${idPrefix}-turno-inicio-${row.id}`}>
                    <input
                      id={`${idPrefix}-turno-inicio-${row.id}`}
                      name="shiftStart"
                      type="time"
                      required
                      value={row.start}
                      className={controlClass}
                      onChange={(e) => updateShift(row.id, { start: e.target.value })}
                    />
                  </Field>
                  <Field label="Fin" htmlFor={`${idPrefix}-turno-fin-${row.id}`}>
                    <input
                      id={`${idPrefix}-turno-fin-${row.id}`}
                      name="shiftEnd"
                      type="time"
                      required
                      value={row.end}
                      className={controlClass}
                      onChange={(e) => updateShift(row.id, { end: e.target.value })}
                    />
                  </Field>
                </div>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="shiftNext"
                    value={String(index)}
                    checked={row.endsNextDay}
                    className="size-5"
                    onChange={(e) => updateShift(row.id, { endsNextDay: e.target.checked })}
                  />
                  Termina al día siguiente
                </label>
                <Button
                  type="button"
                  variant="outline"
                  className="w-fit"
                  onClick={() => removeShift(row.id)}
                >
                  Quitar
                </Button>
              </div>
            ))}
          </div>
          <Button type="button" variant="outline" className="w-fit" onClick={addShift}>
            Agregar turno
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        {occupancyMode === 'FULL_DAY' ? (
          <p className="col-span-2 text-[0.8125rem] text-muted-foreground">
            Montaje y limpieza solo cuentan en «Por horario». En «Día completo» se ignoran; los
            minutos quedan guardados.
          </p>
        ) : null}
        <Field label="Montaje (min antes)" htmlFor={`${idPrefix}-montaje`}>
          <input
            id={`${idPrefix}-montaje`}
            name="bufferBeforeMin"
            type="number"
            min={0}
            defaultValue={values.bufferBeforeMin}
            className={controlClass}
          />
        </Field>
        <Field label="Limpieza (min después)" htmlFor={`${idPrefix}-limpieza`}>
          <input
            id={`${idPrefix}-limpieza`}
            name="bufferAfterMin"
            type="number"
            min={0}
            defaultValue={values.bufferAfterMin}
            className={controlClass}
          />
        </Field>
      </div>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">Anticipo del salón</legend>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="radio"
            name="depositChoice"
            value="company"
            checked={depositChoice === 'company'}
            className="size-5"
            onChange={() => setDepositChoice('company')}
          />
          El de la empresa
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="radio"
            name="depositChoice"
            value="PERCENT"
            checked={depositChoice === 'PERCENT'}
            className="size-5"
            onChange={() => setDepositChoice('PERCENT')}
          />
          Porcentaje
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="radio"
            name="depositChoice"
            value="FIXED"
            checked={depositChoice === 'FIXED'}
            className="size-5"
            onChange={() => setDepositChoice('FIXED')}
          />
          Importe fijo
        </label>
      </fieldset>
      {depositChoice === 'PERCENT' ? (
        <Field label="Porcentaje (%)" htmlFor={`${idPrefix}-deposito-pct`}>
          <input
            id={`${idPrefix}-deposito-pct`}
            name="depositPercent"
            type="number"
            min={0}
            max={100}
            inputMode="numeric"
            defaultValue={values.depositPercent}
            className={controlClass}
          />
        </Field>
      ) : null}
      {depositChoice === 'FIXED' ? (
        <Field label="Importe (MXN)" htmlFor={`${idPrefix}-deposito-monto`}>
          <input
            id={`${idPrefix}-deposito-monto`}
            name="depositAmount"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={values.depositAmount}
            className={controlClass}
          />
        </Field>
      ) : null}

      <FormAlert tone="error" message={state && state.ok === false ? state.error.message : null} />
      <Button type="submit" loading={pending} className={wide ? 'w-full' : 'w-fit'}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </div>
  )
}

/** «Nuevo salón»: el alta vive en una hoja modal; con éxito se cierra y sale el aviso flotante. */
export function NewVenue() {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(createVenueAction, toast, 'Salón creado'),
    null,
  )
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(state)
  const nameRef = useRef<HTMLInputElement>(null)
  if (state !== seen) {
    setSeen(state)
    if (state?.ok) setOpen(false)
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={() => setOpen(true)}>
          <Plus aria-hidden="true" />
          Nuevo salón
        </Button>
      </div>
      <Sheet open={open} onOpenChange={setOpen} title="Nuevo salón" initialFocus={nameRef}>
        <form onSubmit={submitWithoutReset(action)}>
          <VenueFormBody
            idPrefix="salon-nuevo"
            values={NEW_VENUE_DEFAULTS}
            state={state}
            pending={pending}
            submitLabel="Crear salón"
            pendingLabel="Creando…"
            nameRef={nameRef}
          />
        </form>
      </Sheet>
    </>
  )
}

export function EditVenue({
  id,
  values,
  actions,
}: {
  id: string
  values: VenueFormValues
  /** Si se pasa, sustituye al botón «Editar». Recibe la función que abre la hoja. */
  actions?: (openEdit: () => void) => ReactNode
}) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(updateVenueAction, toast, 'Salón guardado'),
    null,
  )
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(state)
  const nameRef = useRef<HTMLInputElement>(null)
  if (state !== seen) {
    setSeen(state)
    if (state?.ok) setOpen(false)
  }
  return (
    <>
      {actions ? (
        actions(() => setOpen(true))
      ) : (
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          Editar
        </Button>
      )}
      <Sheet open={open} onOpenChange={setOpen} title={values.name} initialFocus={nameRef}>
        <form onSubmit={submitWithoutReset(action)}>
          <input type="hidden" name="id" value={id} />
          <VenueFormBody
            idPrefix={`salon-${id}`}
            values={values}
            state={state}
            pending={pending}
            submitLabel="Guardar"
            pendingLabel="Guardando…"
            nameRef={nameRef}
            wide
          />
        </form>
        <ArchiveVenueButton id={id} name={values.name} />
      </Sheet>
    </>
  )
}
