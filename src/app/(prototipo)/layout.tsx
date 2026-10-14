import type { ReactNode } from 'react'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { env } from '@/lib/config'
import { requireCtx } from '@/lib/authz/server'
import { ownerOnly, prototypesAllowed } from '@/modules/prototypes/access'

export const instant = false

export default async function PrototipoLayout({ children }: { children: ReactNode }) {
  await connection()
  const ctx = await requireCtx()
  if (!prototypesAllowed(env.APP_MODE) || !ownerOnly(ctx)) notFound()
  return children
}
