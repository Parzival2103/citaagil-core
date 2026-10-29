'use client'

import { useState } from 'react'
import { ArrowLeftRight, CalendarDays, Check, Pencil, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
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

export function AppointmentActions(props: {
  appointmentId: string
  summary: string
  date: string
  time: string
  /** Hoy en la zona de la cita: reprogramar no elige un día anterior (Hallazgo 22). */
  today: string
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
  const [closing, setClosing] = useState<null | 'DONE' | 'NO_SHOW'>(null)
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

  // Un solo `pending` compartido deshabilita los dos botones de cierre mientras uno está en vuelo (M-5).
  const closePending = done.pending || noShow.pending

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
      <Field label="Motivo para encimar" htmlFor="cita-1">
        <input
          name="overlapOverrideReason"
          required
          minLength={3}
          maxLength={500}
          className={controlClass}
        />
      </Field>
    ) : null

  return (
    <div className="@container grid gap-4">
      <div className="grid gap-2">
        <h3 className="text-sm font-medium text-muted-foreground">Horario y datos</h3>
        <div className="grid grid-cols-2 gap-2 @min-[32rem]:flex @min-[32rem]:flex-wrap">
          <Button
            variant="outline"
            type="button"
            className="w-full @min-[32rem]:w-auto"
            onClick={() => openForm('reschedule')}
          >
            <CalendarDays aria-hidden="true" />
            Reprogramar
          </Button>
          <Button
            variant="outline"
            type="button"
            className="w-full @min-[32rem]:w-auto"
            onClick={() => openForm('edit')}
          >
            <Pencil aria-hidden="true" />
            Editar datos
          </Button>
          {canManage ? (
            <Button
              variant="outline"
              type="button"
              className="col-span-2 w-full @min-[32rem]:w-auto"
              onClick={() => openForm('seller')}
            >
              <ArrowLeftRight aria-hidden="true" />
              Cambiar vendedor
            </Button>
          ) : null}
        </div>
      </div>

      {props.started ? (
        <div className="grid gap-2 border-t border-border pt-4">
          <h3 className="text-sm font-medium text-muted-foreground">Cierre</h3>
          <div className="grid gap-2 @min-[32rem]:flex @min-[32rem]:flex-wrap">
            <Button
              type="button"
              className="w-full @min-[32rem]:w-auto"
              disabled={closePending}
              onClick={() => setClosing('DONE')}
            >
              <Check aria-hidden="true" />
              Marcar realizada
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full @min-[32rem]:w-auto"
              disabled={closePending}
              onClick={() => setClosing('NO_SHOW')}
            >
              <X aria-hidden="true" />
              No asistió
            </Button>
          </div>
          {closing ? (
            <form
              role="alertdialog"
              aria-label="Confirmar cierre de la cita"
              onSubmit={closing === 'DONE' ? done.onSubmit : noShow.onSubmit}
              className="grid gap-2 rounded-md border border-border p-3"
            >
              <p className="font-semibold [overflow-wrap:anywhere]">
                ¿Marcar {props.summary} como {closing === 'DONE' ? 'realizada' : 'no asistió'}?
              </p>
              <p className="text-sm text-muted-foreground">No se puede deshacer.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={closePending}>
                  {closePending
                    ? 'Guardando…'
                    : closing === 'DONE'
                      ? 'Sí, marcar realizada'
                      : 'Sí, no asistió'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={closePending}
                  onClick={() => setClosing(null)}
                >
                  No, volver
                </Button>
              </div>
            </form>
          ) : null}
          <FormError message={done.error ?? noShow.error} />
        </div>
      ) : null}

      {open === 'reschedule' ? (
        <form
          onSubmit={reschedule.onSubmit}
          className="grid max-w-md gap-2 rounded-md border border-border p-3"
        >
          <p className="font-semibold">Reprogramar</p>
          <p className="text-sm">
            Los avisos pendientes se cancelan y se programan para la nueva hora.
          </p>
          <Field label="Nueva fecha" htmlFor="cita-2">
            <input
              type="date"
              name="date"
              required
              min={props.today}
              defaultValue={props.date}
              onChange={clearOverlap('reschedule')}
              className={controlClass}
            />
          </Field>
          <Field label="Nueva hora" htmlFor="cita-3">
            <input
              type="time"
              name="time"
              required
              defaultValue={props.time}
              onChange={clearOverlap('reschedule')}
              className={controlClass}
            />
          </Field>
          <Field label="Duración (minutos)" htmlFor="cita-4">
            <input
              type="number"
              name="durationMin"
              min={15}
              max={480}
              step={5}
              defaultValue={props.durationMin}
              onChange={clearOverlap('reschedule')}
              className={controlClass}
            />
          </Field>
          {overrideField}
          {overlap && !canManage ? (
            <p className="text-sm">
              Elige otra hora: el vendedor ya tiene una cita en ese horario.
            </p>
          ) : null}
          <FormError message={reschedule.error} />
          <div className="flex flex-wrap gap-2">
            <Button loading={reschedule.pending} type="submit">
              {reschedule.pending ? 'Guardando…' : 'Guardar nueva hora'}
            </Button>
            <Button variant="ghost" type="button" onClick={close}>
              No cambiar
            </Button>
          </div>
        </form>
      ) : null}

      {open === 'edit' ? (
        <form
          onSubmit={edit.onSubmit}
          className="grid max-w-md gap-2 rounded-md border border-border p-3"
        >
          <p className="font-semibold">Editar datos</p>
          <Field label="Tipo" htmlFor="cita-5">
            <select name="kind" defaultValue={props.kind} className={controlClass}>
              <option value="VISIT">Visita</option>
              <option value="CALL">Llamada</option>
            </select>
          </Field>
          <Field label="Salón" htmlFor="cita-6">
            <select name="venueId" defaultValue={props.venueId ?? ''} className={controlClass}>
              <option value="">Sin salón</option>
              {props.venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Fecha de interés" htmlFor="cita-7">
            <input
              type="date"
              name="interestDate"
              defaultValue={props.interestDate ?? ''}
              className={controlClass}
            />
          </Field>
          <Field label="Notas" htmlFor="cita-8">
            <textarea
              name="notes"
              maxLength={2000}
              rows={3}
              defaultValue={props.notes ?? ''}
              className={`${controlClass} py-2`}
            />
          </Field>
          <FormError message={edit.error} />
          <div className="flex flex-wrap gap-2">
            <Button loading={edit.pending} type="submit">
              {edit.pending ? 'Guardando…' : 'Guardar datos'}
            </Button>
            <Button variant="ghost" type="button" onClick={close}>
              No cambiar
            </Button>
          </div>
        </form>
      ) : null}

      {open === 'seller' && props.sellers ? (
        <form
          onSubmit={seller.onSubmit}
          className="grid max-w-md gap-2 rounded-md border border-border p-3"
        >
          <p className="font-semibold">Cambiar vendedor</p>
          <Field label="Vendedor" htmlFor="cita-9">
            <select
              name="sellerId"
              defaultValue={props.sellerId}
              onChange={clearOverlap('seller')}
              className={controlClass}
            >
              {props.sellers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Motivo del cambio" htmlFor="cita-10">
            <input name="reason" required minLength={3} maxLength={500} className={controlClass} />
          </Field>
          {overrideField}
          <FormError message={seller.error} />
          <div className="flex flex-wrap gap-2">
            <Button loading={seller.pending} type="submit">
              {seller.pending ? 'Guardando…' : 'Cambiar vendedor'}
            </Button>
            <Button variant="ghost" type="button" onClick={close}>
              No cambiar
            </Button>
          </div>
        </form>
      ) : null}

      <div className="border-t border-border pt-4">
        <Button
          variant="destructive"
          type="button"
          className="w-full @min-[32rem]:w-auto"
          onClick={() => openForm('cancel')}
        >
          <Trash2 aria-hidden="true" />
          Cancelar cita
        </Button>
      </div>

      {open === 'cancel' ? (
        <form
          onSubmit={cancel.onSubmit}
          className="grid max-w-md gap-2 rounded-md border border-destructive p-3"
        >
          <p className="font-semibold">Cancelar la cita</p>
          <p className="text-sm [overflow-wrap:anywhere]">
            Se cancela {props.summary}. Los avisos pendientes no se enviarán.
          </p>
          <Field label="Motivo de la cancelación" htmlFor="cita-11">
            <input name="reason" required minLength={3} maxLength={500} className={controlClass} />
          </Field>
          <FormError message={cancel.error} />
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" loading={cancel.pending} type="submit">
              {cancel.pending ? 'Cancelando…' : 'Sí, cancelar la cita'}
            </Button>
            <Button variant="ghost" type="button" onClick={close}>
              No cancelar
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
