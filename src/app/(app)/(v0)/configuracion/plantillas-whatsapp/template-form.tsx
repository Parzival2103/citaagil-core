'use client'

import { Calendar, ChevronDown, Clock, Eye, Play, RefreshCw, type LucideIcon } from 'lucide-react'
import { startTransition, useActionState, useId, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { useToast, withToast } from '@/components/toast'
import { cn } from 'cn'
import {
  RECIPIENTS_LABEL,
  renderTemplate,
  SAMPLE_VALUES,
  TEMPLATE_LABEL,
  TEMPLATE_VARIABLES,
  VARIABLE_LABEL,
  type TemplateKey,
  type TemplateVariable,
} from '@/modules/notifications/domain/templates'
import { updateMessageTemplateAction } from './actions'

const BODY_MAX = 1000

const CARD_RECIPIENTS = {
  STAFF: 'Vendedor',
  CUSTOMER: 'Cliente',
  BOTH: 'Vendedor y cliente',
} as const

/** Glifo oficial de WhatsApp. El verde es el de la marca, no un token de Cita Ágil. */
function WhatsAppMark() {
  return (
    <span
      aria-hidden="true"
      className="grid size-11 shrink-0 place-items-center rounded-full"
      style={{ backgroundColor: 'var(--whatsapp)' }}
    >
      <svg viewBox="0 0 24 24" className="size-7" fill="#fff">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413" />
      </svg>
    </span>
  )
}

const TEMPLATE_MARK: Record<TemplateKey, { icon: LucideIcon; tone: string }> = {
  'appointment.created': { icon: Calendar, tone: 'bg-info/15 text-info' },
  'appointment.h1': { icon: Clock, tone: 'bg-primary/15 text-primary-on-page' },
  'appointment.m30': { icon: Clock, tone: 'bg-primary/15 text-primary-on-page' },
  'appointment.start': { icon: Play, tone: 'bg-info/15 text-info' },
  'appointment.rescheduled': { icon: RefreshCw, tone: 'bg-warning/20 text-warning' },
}

export function TemplateList({
  rows,
}: {
  rows: {
    key: TemplateKey
    body: string
    recipients: 'STAFF' | 'CUSTOMER' | 'BOTH'
    enabled: boolean
  }[]
}) {
  const [openKey, setOpenKey] = useState<TemplateKey | null>(null)
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3 rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10">
        <WhatsAppMark />
        <p className="text-sm text-muted-foreground">
          Personaliza los mensajes que se envían a tus vendedores o clientes en cada etapa de la
          cita.
        </p>
      </div>
      {rows.map((row) => (
        <TemplateForm
          key={row.key}
          templateKey={row.key}
          body={row.body}
          recipients={row.recipients}
          enabled={row.enabled}
          open={openKey === row.key}
          onToggle={() => setOpenKey(openKey === row.key ? null : row.key)}
        />
      ))}
    </div>
  )
}

function TemplateForm(props: {
  templateKey: TemplateKey
  body: string
  recipients: 'STAFF' | 'CUSTOMER' | 'BOTH'
  enabled: boolean
  open: boolean
  onToggle: () => void
}) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(updateMessageTemplateAction, toast, 'Guardado'),
    null,
  )
  // Todo el estado del formulario es controlado y el componente no se remonta al guardar: así lo
  // guardado se queda en pantalla tras el aviso «Guardado» (un toast flotante) y un error de
  // validación no revierte lo que la persona escribió. Se envía con `onSubmit` y no con
  // `<form action>` porque este último restablece el formulario al terminar y devolvería el select
  // y la casilla a su valor inicial.
  const [body, setBody] = useState(props.body)
  const [recipients, setRecipients] = useState(props.recipients)
  const [enabled, setEnabled] = useState(props.enabled)
  const [variable, setVariable] = useState<TemplateVariable | ''>('')
  const area = useRef<HTMLTextAreaElement>(null)
  const headingId = useId()
  const panelId = useId()
  const variableLabelId = useId()
  const label = TEMPLATE_LABEL[props.templateKey]
  const mark = TEMPLATE_MARK[props.templateKey]
  const Icon = mark.icon
  const shownEnabled = props.open ? enabled : props.enabled
  const shownRecipients = props.open ? recipients : props.recipients

  function insert() {
    if (!variable) return
    const el = area.current
    const marker = `{{${variable}}}`
    const start = el?.selectionStart ?? body.length
    const end = el?.selectionEnd ?? body.length
    setBody(`${body.slice(0, start)}${marker}${body.slice(end)}`)
    const caret = start + marker.length
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(caret, caret)
    })
  }

  function cancel() {
    setBody(props.body)
    setRecipients(props.recipients)
    setEnabled(props.enabled)
    setVariable('')
    props.onToggle()
  }

  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 rounded-card bg-card shadow-sm ring-1 ring-foreground/10"
    >
      <button
        type="button"
        aria-expanded={props.open}
        aria-controls={panelId}
        onClick={props.onToggle}
        className="flex w-full items-center gap-3 p-4 text-left"
      >
        <span
          aria-hidden="true"
          className={cn('grid size-11 shrink-0 place-items-center rounded-full', mark.tone)}
        >
          <Icon className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span id={headingId} className="block font-semibold [overflow-wrap:anywhere]">
            {label}
          </span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            {CARD_RECIPIENTS[shownRecipients]}
          </span>
        </span>
        <Badge tone={shownEnabled ? 'success' : 'danger'} filled className="shrink-0">
          {shownEnabled ? 'Habilitada' : 'Deshabilitada'}
        </Badge>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'size-5 shrink-0 text-muted-foreground transition-transform',
            props.open && 'rotate-180',
          )}
        />
      </button>
      {props.open ? (
        <form
          id={panelId}
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            startTransition(() => action(data))
          }}
          className="grid gap-4 px-4 pb-4"
        >
          <input type="hidden" name="key" value={props.templateKey} />
          <label className="grid gap-1">
            <span>Texto del mensaje</span>
            <textarea
              ref={area}
              name="body"
              required
              maxLength={BODY_MAX}
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className={`${controlClass} py-2`}
            />
            <span className="text-right text-xs text-muted-foreground tabular-nums">
              {body.length}/{BODY_MAX}
            </span>
          </label>
          <div className="grid gap-1">
            <span id={variableLabelId}>Insertar variable</span>
            <div className="flex gap-2">
              <select
                aria-labelledby={variableLabelId}
                value={variable}
                onChange={(e) => setVariable(e.target.value as TemplateVariable | '')}
                className={cn(controlClass, 'min-w-0 flex-1')}
              >
                <option value="">Selecciona una variable</option>
                {TEMPLATE_VARIABLES.map((item) => (
                  <option key={item} value={item}>
                    {VARIABLE_LABEL[item]}
                  </option>
                ))}
              </select>
              <Button type="button" variant="outline" disabled={!variable} onClick={insert}>
                Insertar
              </Button>
            </div>
          </div>
          <div className="grid gap-2">
            <p className="flex items-center gap-2 font-semibold">
              <Eye className="size-4" aria-hidden="true" />
              Vista previa
            </p>
            <p className="rounded-card bg-muted p-3 text-sm whitespace-pre-line [overflow-wrap:anywhere]">
              {renderTemplate(body, SAMPLE_VALUES)}
            </p>
            <p className="text-sm text-muted-foreground">
              Datos de ejemplo. No se enviará ningún mensaje.
            </p>
          </div>
          <label className="grid gap-1">
            <span>Destinatarios</span>
            <select
              name="recipients"
              value={recipients}
              onChange={(e) => setRecipients(e.target.value as typeof recipients)}
              className={controlClass}
            >
              {(['STAFF', 'CUSTOMER', 'BOTH'] as const).map((item) => (
                <option key={item} value={item}>
                  {RECIPIENTS_LABEL[item]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
            <span>Habilitar mensaje automático</span>
            <span className="relative inline-flex h-7 w-12 shrink-0">
              <input
                type="checkbox"
                name="enabled"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
              />
              <span className="absolute inset-0 rounded-full bg-muted transition-colors peer-checked:bg-primary peer-focus-visible:ring-[3px] peer-focus-visible:ring-primary-on-page/40" />
              <span className="absolute top-0.5 left-0.5 size-6 rounded-full bg-card shadow-sm transition-transform peer-checked:translate-x-5" />
            </span>
          </label>
          <FormError message={state && !state.ok ? state.error.message : null} />
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={cancel}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending} className="flex-1">
              {pending ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  )
}
