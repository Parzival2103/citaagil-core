'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Section } from '@/components/ui/section'
import { Surface } from '@/components/ui/surface'
import { FormError } from '@/components/ui/form-alert'
import { useToast, withToast } from '@/components/toast'
import { updateDocumentSettingsAction } from './actions'

export function DocumentSettingsForm({ autoIssueContract }: { autoIssueContract: boolean }) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(updateDocumentSettingsAction, toast, 'Guardado'),
    null,
  )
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
            Si lo apagas, el contrato se emite desde la pestaña Documentos de cada evento
            confirmado.
          </p>
          <FormError message={state && !state.ok ? state.error.message : null} />
          <Button type="submit" loading={pending} className="w-fit">
            {pending ? 'Guardando…' : 'Guardar'}
          </Button>
        </form>
      </Surface>
    </Section>
  )
}
