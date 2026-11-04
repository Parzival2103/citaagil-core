'use client'

import { useRouter } from 'next/navigation'
import { useActionState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { changeTemporaryPasswordAction } from './actions'
import { withSubmitFailure } from '@/app/(app)/submit-failure'

export function ChangePasswordForm() {
  const router = useRouter()
  const [state, action, pending] = useActionState(
    withSubmitFailure(changeTemporaryPasswordAction),
    null,
  )

  useEffect(() => {
    if (!state?.ok) return
    router.replace('/inicio')
    router.refresh()
  }, [state, router])

  const error = state && !state.ok ? state.error.message : null

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-2">
        <Label htmlFor="password">Nueva contraseña (mínimo 10)</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          className="h-11 text-base"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirm">Confirmar contraseña</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          className="h-11 text-base"
        />
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Guardando…' : 'Guardar'}
      </Button>
    </form>
  )
}
