'use client'

import { useState } from 'react'
import { fieldClass, primaryButton } from '../../eventos/[id]/form-styles'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../../use-submit'
import {
  cancelAppointmentAction,
  changeAppointmentSellerAction,
  closeAppointmentAction,
  rescheduleAppointmentAction,
  updateAppointmentAction,
} from '../actions'

type Option = { id: string; name: string }
const secondary = 'inline-flex min-h-11 w-fit items-center border border-border px-3.5'
const danger =
  'inline-flex min-h-11 w-fit items-center border border-destructive px-3.5 text-destructive'

export function AppointmentActions(props: {
  appointmentId: string
  summary: string
  date: string
  time: string
  durationMin: number
  kind: 'VISIT' | 'CALL'
  venueId: string | null
  interestDate: string | null
  notes: string | null
  venues: Option[]
  sellers: Option[] | null
  sellerId: string
  started: boolean
}) {
  const [open, setOpen] = useState<null | 'reschedule' | 'edit' | 'seller' | 'cancel'>(null)
  const [overlap, setOverlap] = useState(false)
  const canManage = props.sellers !== null
  const reschedule = useSubmit(
    async (fd) => {
      const r = await rescheduleAppointmentAction(props.appointmentId, fd)
      if (!r.ok) setOverlap(r.error.code === 'APPOINTMENT_OVERLAP')
      return r
    },
    { idempotent: true, onSuccess: close },
  )
  const edit = useSubmit((fd) => updateAppointmentAction(props.appointmentId, fd), {
    idempotent: true,
    onSuccess: close,
  })
  const seller = useSubmit(
    async (fd) => {
      const r = await changeAppointmentSellerAction(props.appointmentId, fd)
      if (!r.ok) setOverlap(r.error.code === 'APPOINTMENT_OVERLAP')
      return r
    },
    { idempotent: true, onSuccess: close },
  )
  const cancel = useSubmit((fd) => cancelAppointmentAction(props.appointmentId, fd), {
    idempotent: true,
    onSuccess: close,
  })
  const done = useSubmit((fd) => closeAppointmentAction(props.appointmentId, 'DONE', fd), {
    idempotent: true,
  })
  const noShow = useSubmit((fd) => closeAppointmentAction(props.appointmentId, 'NO_SHOW', fd), {
    idempotent: true,
  })

  // Un solo estado `overlap` sirve a dos formularios: se reinicia al abrir cada uno, y los errores
  // de cada formulario (también el de encimado) no sobreviven a cerrarlo ni a reabrirlo.
  function clearErrors() {
    reschedule.clearError()
    edit.clearError()
    seller.clearError()
    cancel.clearError()
  }
  function close() {
    setOpen(null)
    setOverlap(false)
    clearErrors()
  }
  function openForm(form: 'reschedule' | 'edit' | 'seller' | 'cancel') {
    setOverlap(false)
    clearErrors()
    setOpen(form)
  }
  // Al cambiar hora, duración o vendedor el aviso de encimado ya no aplica: se va con su error.
  const clearOverlap = (which: 'reschedule' | 'seller') => () => {
    if (!overlap) return
    setOverlap(false)
    ;(which === 'reschedule' ? reschedule : seller).clearError()
  }

  const overrideField =
    overlap && canManage ? (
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
    ) : null

  return (
    <div className="mt-4 grid gap-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={secondary} onClick={() => openForm('reschedule')}>
          Reprogramar
        </button>
        <button type="button" className={secondary} onClick={() => openForm('edit')}>
          Editar datos
        </button>
        {canManage ? (
          <button type="button" className={secondary} onClick={() => openForm('seller')}>
            Cambiar vendedor
          </button>
        ) : null}
        <button type="button" className={danger} onClick={() => openForm('cancel')}>
          Cancelar cita
        </button>
      </div>

      {props.started ? (
        <div className="flex flex-wrap gap-2">
          <form onSubmit={done.onSubmit}>
            <button type="submit" className={primaryButton} disabled={done.pending}>
              {done.pending ? 'Guardando…' : 'Marcar realizada'}
            </button>
          </form>
          <form onSubmit={noShow.onSubmit}>
            <button type="submit" className={secondary} disabled={noShow.pending}>
              {noShow.pending ? 'Guardando…' : 'No asistió'}
            </button>
          </form>
          <FormError message={done.error ?? noShow.error} />
        </div>
      ) : null}

      {open === 'reschedule' ? (
        <form
          onSubmit={reschedule.onSubmit}
          className="grid max-w-md gap-2 border border-border p-3"
        >
          <p className="font-semibold">Reprogramar</p>
          <p className="text-sm">
            Los avisos pendientes se cancelan y se programan para la nueva hora.
          </p>
          <label className="grid gap-1">
            <span>Nueva fecha</span>
            <input
              type="date"
              name="date"
              required
              defaultValue={props.date}
              onChange={clearOverlap('reschedule')}
              className={fieldClass}
            />
          </label>
          <label className="grid gap-1">
            <span>Nueva hora</span>
            <input
              type="time"
              name="time"
              required
              defaultValue={props.time}
              onChange={clearOverlap('reschedule')}
              className={fieldClass}
            />
          </label>
          <label className="grid gap-1">
            <span>Duración (minutos)</span>
            <input
              type="number"
              name="durationMin"
              min={15}
              max={480}
              step={5}
              defaultValue={props.durationMin}
              onChange={clearOverlap('reschedule')}
              className={fieldClass}
            />
          </label>
          {overrideField}
          {overlap && !canManage ? (
            <p className="text-sm">
              Elige otra hora: el vendedor ya tiene una cita en ese horario.
            </p>
          ) : null}
          <FormError message={reschedule.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={reschedule.pending}>
              {reschedule.pending ? 'Guardando…' : 'Guardar nueva hora'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={close}>
              No cambiar
            </button>
          </div>
        </form>
      ) : null}

      {open === 'edit' ? (
        <form onSubmit={edit.onSubmit} className="grid max-w-md gap-2 border border-border p-3">
          <p className="font-semibold">Editar datos</p>
          <label className="grid gap-1">
            <span>Tipo</span>
            <select name="kind" defaultValue={props.kind} className={fieldClass}>
              <option value="VISIT">Visita</option>
              <option value="CALL">Llamada</option>
            </select>
          </label>
          <label className="grid gap-1">
            <span>Salón</span>
            <select name="venueId" defaultValue={props.venueId ?? ''} className={fieldClass}>
              <option value="">Sin salón</option>
              {props.venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span>Fecha de interés</span>
            <input
              type="date"
              name="interestDate"
              defaultValue={props.interestDate ?? ''}
              className={fieldClass}
            />
          </label>
          <label className="grid gap-1">
            <span>Notas</span>
            <textarea
              name="notes"
              maxLength={2000}
              rows={3}
              defaultValue={props.notes ?? ''}
              className={`${fieldClass} py-2`}
            />
          </label>
          <FormError message={edit.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={edit.pending}>
              {edit.pending ? 'Guardando…' : 'Guardar datos'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={close}>
              No cambiar
            </button>
          </div>
        </form>
      ) : null}

      {open === 'seller' && props.sellers ? (
        <form onSubmit={seller.onSubmit} className="grid max-w-md gap-2 border border-border p-3">
          <p className="font-semibold">Cambiar vendedor</p>
          <label className="grid gap-1">
            <span>Vendedor</span>
            <select
              name="sellerId"
              defaultValue={props.sellerId}
              onChange={clearOverlap('seller')}
              className={fieldClass}
            >
              {props.sellers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span>Motivo del cambio</span>
            <input name="reason" required minLength={3} maxLength={500} className={fieldClass} />
          </label>
          {overrideField}
          <FormError message={seller.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={seller.pending}>
              {seller.pending ? 'Guardando…' : 'Cambiar vendedor'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={close}>
              No cambiar
            </button>
          </div>
        </form>
      ) : null}

      {open === 'cancel' ? (
        <form
          onSubmit={cancel.onSubmit}
          className="grid max-w-md gap-2 border border-destructive p-3"
        >
          <p className="font-semibold">Cancelar la cita</p>
          <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
            Se cancela {props.summary}. Los avisos pendientes no se enviarán.
          </p>
          <label className="grid gap-1">
            <span>Motivo de la cancelación</span>
            <input name="reason" required minLength={3} maxLength={500} className={fieldClass} />
          </label>
          <FormError message={cancel.error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={danger} disabled={cancel.pending}>
              {cancel.pending ? 'Cancelando…' : 'Sí, cancelar la cita'}
            </button>
            <button type="button" className="min-h-11 px-3" onClick={close}>
              No cancelar
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
