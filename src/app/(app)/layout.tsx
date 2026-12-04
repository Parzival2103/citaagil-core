import { Suspense, type ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { MaintenanceBanner } from '@/components/maintenance-banner'
import { AppShell } from '@/components/shell/app-shell'
import { LockDocumentScroll } from '@/components/shell/lock-document-scroll'
import { moreItems } from '@/components/shell/more-items'
import { ToastProvider } from '@/components/toast'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { prisma } from '@/lib/db'
import { areaOn, currentPlan } from '@/lib/plan'
import { landingQueries } from '@/modules/landing/queries'
import { logoDataUrl } from '@/modules/appearance/logo-src'
import { settingsQueries } from '@/modules/settings/queries'
import { venuesQueries } from '@/modules/venues/queries'
import { needsOnboarding } from '@/usecases/onboarding-progress'

export const instant = false

export default async function AppLayout({ children }: { children: ReactNode }) {
  const ctx = await requireCtx()
  if (ctx.actor.kind === 'user') {
    const pending = await prisma.user.findUnique({
      where: { id: ctx.actor.id },
      select: { mustChangePassword: true },
    })
    if (pending?.mustChangePassword) redirect('/cambiar-contrasena')
    if (await needsOnboarding(ctx)) redirect('/empezar')
  }
  const plan = currentPlan().name
  const more = moreItems(ctx, plan)
  const seller = ctx.actor.kind === 'user' && ctx.actor.role === 'SELLER'
  const direct = seller
    ? more.filter(
        (item): item is Extract<typeof item, { id: 'citas' | 'comisiones' }> =>
          item.id === 'citas' || item.id === 'comisiones',
      )
    : undefined
  const [company, venues, landingPublished] = await Promise.all([
    settingsQueries.getCompany(),
    venuesQueries.listForCtx(ctx),
    landingQueries.hasPublished(),
  ])
  const logoSrc = await logoDataUrl(company.logoPath)
  return (
    <ToastProvider>
      <AppShell
        banner={
          <Suspense fallback={null}>
            <MaintenanceBanner />
          </Suspense>
        }
        companyName={company.name}
        logoSrc={logoSrc}
        userName={ctx.actor.kind === 'user' ? ctx.actor.name : 'sistema'}
        publicHref={landingPublished ? '/' : null}
        venues={venues.map(({ id, name }) => ({ id, name }))}
        more={more}
        cobros={can(ctx, 'cash.read') && areaOn(plan, 'cobros')}
        includeCobros={areaOn(plan, 'cobros')}
        {...(direct ? { direct } : {})}
      >
        <LockDocumentScroll />
        {children}
      </AppShell>
    </ToastProvider>
  )
}
