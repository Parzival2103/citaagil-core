import { notFound } from 'next/navigation'
import { PageHeader } from '@/components/ui/page-header'
import { Surface } from '@/components/ui/surface'
import { areaOn, currentPlan } from '@/lib/plan'
import { requireCtx } from '@/lib/authz/server'
import { logoDataUrl } from '@/modules/appearance/logo-src'
import { appearanceQueries } from '@/modules/appearance/queries'
import { AppearanceForm } from './appearance-form'

export const instant = false

export const metadata = { title: 'Apariencia' }

export default async function AppearancePage() {
  const ctx = await requireCtx()
  if (ctx.actor.kind !== 'user' || ctx.actor.role !== 'OWNER') notFound()
  const appearance = await appearanceQueries.getAppearance()
  return (
    <>
      <PageHeader title="Apariencia" description="Color, logo y esquema" />
      <Surface>
        <AppearanceForm
          documentsOn={areaOn(currentPlan().name, 'documents')}
          appearance={{
            name: appearance.name,
            primaryColor: appearance.primaryColor,
            menuScheme: appearance.menuScheme,
            logoSrc: await logoDataUrl(appearance.logoPath),
          }}
        />
      </Surface>
    </>
  )
}
