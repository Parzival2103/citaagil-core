'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/form-message'
import { updateDocumentSettingsAction } from './actions'

export function DocumentSettingsForm({ autoIssueContract }: { autoIssueContract: boolean }) {
  const [state, action, pending] = useActionState(updateDocumentSettingsAction, null)
  return (
    <form action={action} className="grid gap-3">
      <h2 className="text-lg font-semibold">Documentos</h2>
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
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Guardando…' : 'Guardar'}
      </Button>
    </form>
  )
}
