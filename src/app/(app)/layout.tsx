import type { ReactNode } from 'react'
import { AppShell } from '@/components/shell/app-shell'
import { moreItems } from '@/components/shell/more-items'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'

export const instant = false

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  const [company, venues, modules] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    appearanceQueries.getModules(ctx),
  ])
  return (
    <AppShell
      companyName={company.name}
      userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
      venues={venues.map(({ id, name }) => ({ id, name }))}
      more={moreItems(ctx, modules)}
      cobros={can(ctx, 'payment.review')}
    >
      {children}
    </AppShell>
  )
}
