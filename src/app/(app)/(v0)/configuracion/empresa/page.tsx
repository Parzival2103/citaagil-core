import { Suspense } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { Section } from '@/components/ui/section'
import { PageSkeleton } from '@/components/ui/skeleton'
import { Surface } from '@/components/ui/surface'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { settingsQueries } from '@/modules/settings/queries'
import { CompanyForm } from './company-form'
import { DocumentSettingsForm } from './document-settings-form'

export const metadata = { title: 'Empresa' }

export default async function CompanyPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'settings.manage')
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CompanySettings ctx={ctx} />
    </Suspense>
  )
}

async function CompanySettings({ ctx }: { ctx: Ctx }) {
  const documents = areaOn(currentPlan().name, 'documents')
  const company = await settingsQueries.getCompanyPrivate(ctx)
  const settings = documents ? await settingsQueries.getSettings(ctx) : null
  return (
    <>
      <PageHeader
        title="Empresa"
        description={documents ? 'Datos del negocio y documentos' : 'Datos del negocio'}
      />
      <div className="grid gap-section">
        <Section id="datos-empresa" title="Datos de la empresa">
          <Surface>
            <CompanyForm
              company={{
                name: company.name,
                legalName: company.legalName,
                phone: company.phone,
                email: company.email,
                address: company.address,
                timeZone: company.timeZone,
                timeZoneLockedAt: company.timeZoneLockedAt,
              }}
            />
          </Surface>
        </Section>
        {settings ? <DocumentSettingsForm autoIssueContract={settings.autoIssueContract} /> : null}
      </div>
    </>
  )
}
