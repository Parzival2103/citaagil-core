import type { Result } from '@/lib/result'
import { FormAlert } from '@/components/ui/form-alert'

export function FormMessage({
  state,
  success = 'Guardado',
}: {
  state: Result<unknown> | null
  success?: string
}) {
  if (!state) return null
  return state.ok ? (
    <FormAlert tone="success" message={success} />
  ) : (
    <FormAlert tone="error" message={state.error.message} />
  )
}
