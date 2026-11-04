import { areaOn, currentPlan } from '@/lib/plan'
import { formatMoney } from '@/lib/money'
import { settingsQueries } from '@/modules/settings/queries'
import { loadWizard } from '../wizard'
import { WizardFrame } from '../wizard-frame'
import { PoliciesStepForm } from './policies-step-form'

export const instant = false
export const metadata = { title: 'Políticas' }

export default async function PoliciesStepPage() {
  const { ctx, bar, position, total, prev } = await loadWizard('politicas')
  const settings = await settingsQueries.getSettings(ctx)
  const showSales = areaOn(currentPlan().name, 'catalog')
  return (
    <WizardFrame
      title="Políticas"
      description={
        showSales
          ? 'Cuánto dura un apartado, el anticipo mínimo y el descuento del vendedor. Valores sugeridos por salones que confían en Cita Ágil.'
          : 'Cuántas horas dura un apartado antes de liberarse. Valor sugerido por salones que confían en Cita Ágil.'
      }
      bar={bar}
      position={position}
      total={total}
    >
      <PoliciesStepForm
        backHref={prev}
        showSales={showSales}
        policies={{
          holdHours: settings.holdHours,
          settlementDaysBefore: settings.settlementDaysBefore,
          sellerDiscountPercent: settings.sellerMaxDiscountBps / 100,
          depositRuleType: settings.depositRuleType,
          depositPercent:
            settings.depositRuleType === 'PERCENT'
              ? String(Number(settings.depositRuleValue) / 100)
              : '20',
          depositAmount:
            settings.depositRuleType === 'FIXED'
              ? formatMoney(settings.depositRuleValue)
              : formatMoney(100_000n),
        }}
      />
    </WizardFrame>
  )
}
