'use client'

import { useActionState } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { useToast, withToast } from '@/components/toast'
import { updateUserCommissionAction } from './actions'

export function UserCommissionForm({
  userId,
  defaultCommissionBps,
}: {
  userId: string
  defaultCommissionBps: number
}) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(updateUserCommissionAction, toast, 'Guardado'),
    null,
  )
  return (
    <form onSubmit={submitWithoutReset(action)} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="userId" value={userId} />
      <label className="grid gap-1.5">
        <span className="text-sm font-medium">% de comisión por defecto</span>
        <input
          name="defaultCommissionPercent"
          type="number"
          min={0}
          max={100}
          step={1}
          defaultValue={defaultCommissionBps / 100}
          required
          className={controlClass}
        />
      </label>
      <Button type="submit" variant="outline" loading={pending}>
        {pending ? 'Guardando…' : 'Guardar comisión'}
      </Button>
      <FormError message={state && !state.ok ? state.error.message : null} />
    </form>
  )
}
