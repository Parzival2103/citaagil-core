'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Section } from '@/components/ui/section'
import { Surface } from '@/components/ui/surface'
import { FormMessage } from '@/components/form-message'
import { updateDocumentSettingsAction } from './actions'

export function DocumentSettingsForm({ autoIssueContract }: { autoIssueContract: boolean }) {
  const [state, action, pending] = useActionState(updateDocumentSettingsAction, null)
  return (
    <Section id="documentos" title="Documentos">
      <Surface>
      <form action={action} className="grid gap-3">
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="autoIssueContract"
            defaultChecked={autoIssueContract}
            className="size-6"
          />
          <span>Emitir el contrato automáticamente al confirmar</span>
        </label>
        <p className="text-sm text-muted-foreground">
          Si lo apagas, el contrato se emite desde la pestaña Documentos de cada evento confirmado.
        </p>
        <FormMessage state={state} />
        <Button type="submit" loading={pending} className="w-fit">
          {pending ? 'Guardando…' : 'Guardar'}
        </Button>
      </form>
      </Surface>
    </Section>
  )
}
