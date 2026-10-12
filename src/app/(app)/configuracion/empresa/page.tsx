import { Suspense } from 'react'
import { authorize } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { settingsQueries } from '@/modules/settings/queries'
import { CompanyForm } from './company-form'

export default function CompanyPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
      <CompanySettings />
    </Suspense>
  )
}

async function CompanySettings() {
  const ctx = await requireCtx()
  authorize(ctx, 'settings.manage')
  const company = await settingsQueries.getCompanyPrivate(ctx)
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
    </section>
  )
}
