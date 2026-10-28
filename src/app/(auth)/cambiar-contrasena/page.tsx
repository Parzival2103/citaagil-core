import { redirect } from 'next/navigation'
import { getCtx } from '@/lib/authz/server'
import { prisma } from '@/lib/db'
import { ChangePasswordForm } from './change-form'

export const metadata = { title: 'Elige tu contraseña' }

export default async function ChangePasswordPage() {
  const ctx = await getCtx()
  if (!ctx || ctx.actor.kind !== 'user') redirect('/login')
  const user = await prisma.user.findUnique({
    where: { id: ctx.actor.id },
    select: { mustChangePassword: true },
  })
  if (!user?.mustChangePassword) redirect('/inicio')
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold">Elige tu contraseña</h1>
        <p className="text-sm text-muted-foreground">
          La contraseña con la que entraste es temporal. Elige una nueva para continuar.
        </p>
      </div>
      <ChangePasswordForm />
    </main>
  )
}
