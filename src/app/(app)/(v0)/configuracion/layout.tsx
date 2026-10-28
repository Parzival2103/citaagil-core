import { Suspense, type ReactNode } from 'react'
import { Page } from '@/components/layout/page'
import { authorize } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { appearanceQueries } from '@/modules/appearance/queries'
import { ConfigNav, ConfigNavFallback } from './config-nav'

export const instant = false

/** Subnavegación que antes vivía en `(v0)/layout.tsx`. Cada página conserva su propio `authorize`. */
export default async function ConfiguracionLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  authorize(ctx, 'settings.manage')
  const modules = await appearanceQueries.getModules(ctx)
  return (
    <Page>
      <div className="grid min-w-0 gap-4">
        <Suspense fallback={<ConfigNavFallback templates={modules.notifications} />}>
          <ConfigNav templates={modules.notifications} />
        </Suspense>
        {children}
      </div>
    </Page>
  )
}
