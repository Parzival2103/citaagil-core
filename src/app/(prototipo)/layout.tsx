import type { ReactNode } from 'react'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { env } from '@/lib/config'
import { requireCtx } from '@/lib/authz/server'
import { prototypesAllowed } from '@/modules/prototypes/access'

export const instant = false

export default async function PrototipoLayout({ children }: { children: ReactNode }) {
  await connection()
  await requireCtx()
  if (!prototypesAllowed(env.APP_MODE)) notFound()
  return children
}
