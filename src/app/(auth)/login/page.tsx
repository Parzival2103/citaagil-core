import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getCtx } from '@/lib/authz/server'
import { LoginForm } from './login-form'

export default function LoginPage() {
  return (
    <Suspense
      fallback={<main className="mx-auto max-w-sm p-6 text-muted-foreground">Cargando…</main>}
    >
      <LoginGate />
    </Suspense>
  )
}

async function LoginGate() {
  if (await getCtx()) redirect('/inicio')
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Cita Ágil</h1>
      <LoginForm />
    </main>
  )
}
