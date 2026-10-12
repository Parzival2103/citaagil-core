import type { Result } from '@/lib/result'

export function FormMessage({
  state,
  success = 'Guardado',
}: {
  state: Result<unknown> | null
  success?: string
}) {
  if (!state) return null
  return state.ok ? (
    <p role="status" className="text-sm text-foreground">
      {success}
    </p>
  ) : (
    <p role="alert" className="text-sm text-destructive">
      {state.error.message}
    </p>
  )
}
