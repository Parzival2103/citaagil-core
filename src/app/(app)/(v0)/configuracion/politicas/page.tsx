import { Suspense } from 'react'
import { PageHeader } from '@/components/ui/page-header'
import { PageSkeleton } from '@/components/ui/skeleton'
import { Surface } from '@/components/ui/surface'
import { authorize, type Ctx } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { areaOn, currentPlan } from '@/lib/plan'
import { formatMoney } from '@/lib/money'
import { settingsQueries } from '@/modules/settings/queries'
import { PoliciesForm } from './policies-form'

export const metadata = { title: 'Políticas' }

export default async function PoliciesPage() {
  const ctx = await requireCtx()
  authorize(ctx, 'settings.manage')
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PoliciesSettings ctx={ctx} />
    </Suspense>
  )
}

async function PoliciesSettings({ ctx }: { ctx: Ctx }) {
  const showSales = areaOn(currentPlan().name, 'catalog')
  const settings = await settingsQueries.getSettings(ctx)
  const depositPercent =
    settings.depositRuleType === 'PERCENT'
      ? String(Number(settings.depositRuleValue) / 100)
      : '0'
  const depositAmount =
    settings.depositRuleType === 'FIXED' ? formatMoney(settings.depositRuleValue) : ''

  return (
    <>
      <PageHeader
        title="Políticas"
        description={
          showSales
            ? 'Horas de apartado, anticipo, liquidación y descuento'
            : 'Horas de apartado'
        }
      />
      <Surface>
        <PoliciesForm
        policies={{
          holdHours: settings.holdHours,
          depositRuleType: settings.depositRuleType,
          depositPercent,
          depositAmount,
          settlementDaysBefore: settings.settlementDaysBefore,
          sellerDiscountPercent: settings.sellerMaxDiscountBps / 100,
        }}
        showSales={showSales}
      />
      </Surface>
    </>
  )
}
