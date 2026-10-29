import { Suspense, type ReactNode } from 'react'
import { Page } from '@/components/layout/page'
import { authorize } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { currentPlan } from '@/lib/plan'
import { ConfigNav, ConfigNavFallback } from './config-nav'
import { configItems } from './config-items'

export const instant = false

/** Subnavegación que antes vivía en `(v0)/layout.tsx`. Cada página conserva su propio `authorize`. */
export default async function ConfiguracionLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  authorize(ctx, 'settings.manage')
  const items = configItems(currentPlan().name)
  return (
    <Page>
      <div className="grid min-w-0 gap-4">
        <Suspense fallback={<ConfigNavFallback items={items} />}>
          <ConfigNav items={items} />
        </Suspense>
        {children}
      </div>
    </Page>
  )
}
