'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { signIn } from '@/lib/auth-client'
import { Button } from '@citaagil/platform/ui/button'
import { Input } from '@citaagil/platform/ui/input'
import { Label } from '@citaagil/platform/ui/label'

export function LoginForm({
  defaultEmail,
  defaultPassword,
}: {
  defaultEmail?: string
  defaultPassword?: string
}) {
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
      const code = signInError.code ?? ''
      const message = signInError.message ?? ''
      setError(
        code === 'INVALID_ORIGIN' || /invalid origin/i.test(message)
          ? 'Sign-in blocked by origin check (proxy port). Retry after refresh.'
          : message && !/invalid email or password/i.test(message)
            ? message
            : 'Incorrect email or password',
      )
      return
    }
    router.replace('/')
    router.refresh()
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
      aria-describedby={error ? 'login-error' : undefined}
    >
      <div className="grid gap-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue={defaultEmail}
          className="h-11 text-base"
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          defaultValue={defaultPassword}
          className="h-11 text-base"
        />
      </div>
      {error ? (
        <p id="login-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  )
}
