import type { ReactNode } from 'react'
import { requireCtx } from '@/lib/authz/server'

export const instant = false

export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireCtx()
  return children
}
