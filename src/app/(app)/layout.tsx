import type { ReactNode } from 'react'
import { AppShell } from '@/components/shell/app-shell'
import { requireCtx } from '@/lib/authz/server'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'

export const instant = false

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  const [company, venues] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
  ])
  return (
    <AppShell
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      venues={venues.map(({ id, name }) => ({ id, name }))}
    >
      {children}
    </AppShell>
  )
}
