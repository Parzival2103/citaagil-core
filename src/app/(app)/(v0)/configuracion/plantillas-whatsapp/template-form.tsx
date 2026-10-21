'use client'

import { startTransition, useActionState, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/form-message'
import {
  RECIPIENTS_LABEL,
  renderTemplate,
  SAMPLE_VALUES,
  TEMPLATE_LABEL,
  TEMPLATE_VARIABLES,
  type TemplateKey,
} from '@/modules/notifications/domain/templates'
import { updateMessageTemplateAction } from './actions'

export function TemplateForm(props: {
  templateKey: TemplateKey
  body: string
  recipients: 'STAFF' | 'CUSTOMER' | 'BOTH'
  enabled: boolean
}) {
  const [state, action, pending] = useActionState(updateMessageTemplateAction, null)
  // Todo el estado del formulario es controlado y el componente no se remonta al guardar: así
  // «Guardado» sobrevive y un error de validación no revierte lo que el usuario puso. Se envía con
  // `onSubmit` y no con `<form action>` porque este último restablece el formulario al terminar y
  // devolvería el select y la casilla a su valor inicial.
  const [body, setBody] = useState(props.body)
  const [recipients, setRecipients] = useState(props.recipients)
  const [enabled, setEnabled] = useState(props.enabled)
  const area = useRef<HTMLTextAreaElement>(null)
  const label = TEMPLATE_LABEL[props.templateKey]
  const headingId = `plantilla-${props.templateKey.replace('.', '-')}`

  function insert(variable: string) {
    const el = area.current
    const marker = `{{${variable}}}`
    const start = el?.selectionStart ?? body.length
    const end = el?.selectionEnd ?? body.length
    setBody(`${body.slice(0, start)}${marker}${body.slice(end)}`)
  }

  return (
    <section aria-labelledby={headingId} className="grid gap-3 border-t border-border py-4">
      <h2 id={headingId} className="text-lg font-semibold">
        {label}
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          startTransition(() => action(data))
        }}
        className="grid gap-3"
      >
        <input type="hidden" name="key" value={props.templateKey} />
        <label className="grid gap-1">
          <span>Texto de &quot;{label}&quot;</span>
          <textarea
            ref={area}
            name="body"
            required
            maxLength={1000}
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="min-h-11 w-full border border-border bg-card px-2.5 py-2 text-base"
          />
        </label>
        <div className="flex flex-wrap gap-2" aria-label="Variables">
          {TEMPLATE_VARIABLES.map((v) => (
            <button
              key={v}
              type="button"
              className="min-h-11 border border-border px-2 text-sm"
              onClick={() => insert(v)}
            >
              {`{{${v}}}`}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Vista previa con datos de ejemplo:</p>
        <p
          className="border border-border bg-card p-2 text-sm"
          style={{ overflowWrap: 'anywhere' }}
        >
          {renderTemplate(body, SAMPLE_VALUES)}
        </p>
        <label className="grid gap-1">
          <span>Destinatarios</span>
          <select
            name="recipients"
            value={recipients}
            onChange={(e) => setRecipients(e.target.value as typeof recipients)}
            className="min-h-11 border border-border bg-card px-2.5"
          >
            {(['STAFF', 'CUSTOMER', 'BOTH'] as const).map((r) => (
              <option key={r} value={r}>
                {RECIPIENTS_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="enabled"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="size-6"
          />
          <span>Habilitada</span>
        </label>
        <FormMessage state={state} />
        <Button type="submit" disabled={pending} className="h-11 w-fit">
          {pending ? 'Guardando…' : 'Guardar'}
        </Button>
      </form>
    </section>
  )
}
