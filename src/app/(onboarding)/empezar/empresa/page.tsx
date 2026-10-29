import { logoDataUrl } from '@/modules/appearance/logo-src'
import { appearanceQueries } from '@/modules/appearance/queries'
import { settingsQueries } from '@/modules/settings/queries'
import { loadWizard } from '../wizard'
import { WizardFrame } from '../wizard-frame'
import { CompanyStepForm } from './company-step-form'
import { zoneOptions } from './time-zones'

export const instant = false
export const metadata = { title: 'Tu empresa' }

export default async function CompanyStepPage() {
  const { ctx, bar, position, total, prev } = await loadWizard('empresa')
  const [appearance, company] = await Promise.all([
    appearanceQueries.getAppearance(),
    settingsQueries.getCompanyPrivate(ctx),
  ])
  return (
    <WizardFrame
      title="Tu empresa"
      description="Cómo se llama tu negocio y cómo quieres que se vea la aplicación."
      bar={bar}
      position={position}
      total={total}
    >
      <CompanyStepForm
        backHref={prev}
        appearance={{
          name: appearance.name === 'Mi empresa' ? '' : appearance.name,
          primaryColor: appearance.primaryColor,
          menuScheme: appearance.menuScheme,
          logoSrc: await logoDataUrl(appearance.logoPath),
        }}
        timeZone={company.timeZone}
        timeZoneLocked={company.timeZoneLockedAt !== null}
        zones={zoneOptions(company.timeZone)}
      />
    </WizardFrame>
  )
}
