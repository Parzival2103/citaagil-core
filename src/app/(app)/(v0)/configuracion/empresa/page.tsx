import { Suspense } from 'react'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { settingsQueries } from '@/modules/settings/queries'
import { CompanyForm } from './company-form'
import { DocumentSettingsForm } from './document-settings-form'

export default async function CompanyPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'settings.manage')
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <CompanySettings ctx={ctx} />
    </Suspense>
  )
}

async function CompanySettings({ ctx }: { ctx: Ctx }) {
  const company = await settingsQueries.getCompanyPrivate(ctx)
  const settings = await settingsQueries.getSettings(ctx)
  return (
    <section className="grid max-w-xl gap-4">
      <h1 className="text-xl font-semibold">Empresa</h1>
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
      <DocumentSettingsForm autoIssueContract={settings.autoIssueContract} />
    </section>
  )
}
