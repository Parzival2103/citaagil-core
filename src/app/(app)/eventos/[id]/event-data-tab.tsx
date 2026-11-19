'use client'

import { useState, type ReactNode } from 'react'
import {
  CalendarDays,
  ClipboardList,
  Clock,
  FileText,
  Info,
  PartyPopper,
  Save,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { cn } from 'cn'
import { submitFailureMessage } from '@/app/(app)/submit-failure'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { useToast } from '@/components/toast'
import { FormError } from '@/components/ui/form-alert'
import { formatLongDate } from '@/lib/calendar-format'
import { capacityWarning } from '@/modules/events/capacity-warning'
import type { LocalDate } from '@/lib/time'
import { updateNonMonetaryAction } from './actions'
import { IconTile, TabSection, detailCardClass } from './detail-section'
import type { EventDetail } from './event-types'

export function EventDataForm({
  event,
  fields,
  today,
}: {
  event: EventDetail
  fields: { date: boolean; type: boolean }
  today: string
}) {
  const toast = useToast()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attendees, setAttendees] = useState(
    event.attendees === null ? '' : String(event.attendees),
  )
  // Solo un aviso: guardar sigue permitido y el servidor no lee la capacidad.
  const guests = attendees.trim() === '' ? Number.NaN : Number(attendees)
  const warning = Number.isFinite(guests) ? capacityWarning(guests, event.venue.capacity) : null
  return (
    <TabSection id="datos-evento" icon={ClipboardList} title="Datos del evento">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          setPending(true)
          setError(null)
          void updateNonMonetaryAction(event.id, fd)
            .then((result) => {
              if (result.ok) toast('Datos guardados')
              else setError(result.error.message)
            })
            .catch(() => void submitFailureMessage().then(setError))
            .finally(() => setPending(false))
        }}
        className={cn(detailCardClass, 'grid gap-3 p-inset sm:grid-cols-2 sm:p-card')}
      >
        {fields.date ? (
          <Field label="Fecha de interés" htmlFor="evento-fecha">
            <input
              name="interestDate"
              type="date"
              // Un evento que ya quedó en el pasado conserva su fecha al editar asistentes o notas;
              // el `min` solo evita elegir un día anterior a hoy (Hallazgo 22).
              {...(event.eventDate >= today ? { min: today } : {})}
              defaultValue={event.eventDate}
              className={controlClass}
            />
          </Field>
        ) : null}
        <div className="grid content-start gap-1.5">
          <Field label="Asistentes" htmlFor="evento-asistentes">
            <input
              name="attendees"
              type="number"
              min={0}
              value={attendees}
              onChange={(e) => setAttendees(e.target.value)}
              className={controlClass}
            />
          </Field>
          <p role="status" className={warning ? 'text-sm text-warning' : 'sr-only'}>
            {warning}
          </p>
        </div>
        {fields.type ? (
          <Field label="Tipo" htmlFor="evento-tipo">
            <input name="type" defaultValue={event.type ?? ''} className={controlClass} />
          </Field>
        ) : null}
        <div className="sm:col-span-2">
          <Field label="Notas" htmlFor="evento-notas">
            <textarea
              name="notes"
              defaultValue={event.notes ?? ''}
              className={`${controlClass} min-h-24`}
            />
          </Field>
        </div>
        <div className="grid gap-3 sm:col-span-2">
          <FormError message={error} />
          <Button type="submit" loading={pending} className="w-fit">
            {pending ? null : <Save aria-hidden />}
            {pending ? 'Guardando…' : 'Guardar datos'}
          </Button>
        </div>
      </form>
    </TabSection>
  )
}

export function EventDataSummary({ event }: { event: EventDetail }) {
  return (
    <TabSection id="datos-evento" icon={ClipboardList} title="Datos del evento">
      <dl className={cn(detailCardClass, 'divide-y divide-border')}>
        <SummaryRow icon={CalendarDays} label="Fecha">
          {formatLongDate(event.eventDate as LocalDate)}
        </SummaryRow>
        {event.startLocal && event.endLocal ? (
          <SummaryRow icon={Clock} label="Horario">
            {event.startLocal} a {event.endLocal}
            {event.endsNextDay ? ' del día siguiente' : ''}
          </SummaryRow>
        ) : null}
        <SummaryRow icon={Users} label="Asistentes">
          {event.attendees ?? 'Sin dato'}
        </SummaryRow>
        <SummaryRow icon={PartyPopper} label="Tipo">
          {event.type ?? 'Sin dato'}
        </SummaryRow>
        <SummaryRow icon={FileText} label="Notas" pre>
          {event.notes ?? 'Sin notas'}
        </SummaryRow>
      </dl>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Los datos se editan mientras el evento es borrador o cotización. Para cambiar fecha u
          horario de un apartado o confirmado se usa Reprogramar.
        </span>
      </p>
    </TabSection>
  )
}

function SummaryRow({
  icon,
  label,
  pre,
  children,
}: {
  icon: LucideIcon
  label: string
  pre?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex items-start gap-3 p-inset">
      <IconTile icon={icon} />
      <div className="grid min-w-0 flex-1 gap-0.5">
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd
          className={cn(
            'font-medium [overflow-wrap:anywhere]',
            pre && 'font-normal whitespace-pre-wrap',
          )}
        >
          {children}
        </dd>
      </div>
    </div>
  )
}
