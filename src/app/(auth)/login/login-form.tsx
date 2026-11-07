'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { signIn } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function LoginForm() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPending(true)
    setError(null)
    const fd = new FormData(e.currentTarget)
    const { error: signInError } = await signIn.email({
      email: String(fd.get('email')),
      password: String(fd.get('password')),
    })
    setPending(false)
    if (signInError) {
      // 429: el tope por correo ya trae cuándo volver; el límite por IP es de un minuto.
      setError(
        signInError.status !== 429
          ? 'Correo o contraseña incorrectos'
          : signInError.message?.startsWith('Demasiados')
            ? signInError.message
            : 'Demasiados intentos. Vuelve a intentar en un minuto.',
      )
      return
    }
    router.replace('/inicio')
    router.refresh()
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
      aria-describedby={error ? 'login-error' : undefined}
    >
      <div className="grid gap-2">
        <Label htmlFor="email">Correo</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          className="h-11 text-base"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Contraseña</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="h-11 text-base"
        />
      </div>
      {error && (
        <p id="login-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Entrando…' : 'Entrar'}
      </Button>
      <p className="text-sm text-muted-foreground">
        ¿Olvidaste tu contraseña? Pide a tu propietario un enlace de recuperación.
      </p>
    </form>
  )
}
