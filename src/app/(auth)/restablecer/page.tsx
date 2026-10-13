import { Suspense } from 'react'
import { ResetForm } from './reset-form'

export default function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>
}) {
  return (
    <Suspense
      fallback={<main className="mx-auto max-w-sm p-6 text-muted-foreground">Cargando…</main>}
    >
      <ResetGate searchParams={searchParams} />
    </Suspense>
  )
}

async function ResetGate({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>
}) {
  const { token, error } = await searchParams
  if (!token || error) {
    return (
      <main className="mx-auto max-w-sm p-6">
        <p role="alert">El enlace no es válido o ya caducó. Solicita uno nuevo.</p>
      </main>
    )
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Nueva contraseña</h1>
      <ResetForm token={token} />
    </main>
  )
}
