'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function ResetForm({ token }: { token: string }) {
  const router = useRouter()
  const [msg, setMsg] = useState<string | null>(null)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const newPassword = String(new FormData(e.currentTarget).get('password'))
    if (newPassword.length < 10) {
      setMsg('Mínimo 10 caracteres')
      return
    }
    const { error } = await authClient.resetPassword({ newPassword, token })
    if (error) {
      setMsg('El enlace no es válido o ya caducó')
      return
    }
    router.replace('/login')
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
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
      {msg && (
        <p role="alert" className="text-sm text-destructive">
          {msg}
        </p>
      )}
      <Button type="submit" className="h-11">
        Guardar
      </Button>
    </form>
  )
}
