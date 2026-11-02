import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { ToastProvider } from '@/components/toast'
import { requireCtx } from '@/lib/authz/server'
import { prisma } from '@/lib/db'

export const instant = false

export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  if (ctx.actor.kind !== 'user' || ctx.actor.role !== 'OWNER') redirect('/inicio')
  const pending = await prisma.user.findUnique({
    where: { id: ctx.actor.id },
    select: { mustChangePassword: true },
  })
  if (pending?.mustChangePassword) redirect('/cambiar-contrasena')
  return <ToastProvider>{children}</ToastProvider>
}
