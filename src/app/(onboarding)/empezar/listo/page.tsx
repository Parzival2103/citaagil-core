import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { OnboardingChecklist } from '@/components/onboarding/checklist'
import { checklistRows } from '@/modules/onboarding/links'
import { loadWizard } from '../wizard'
import { WizardFooter } from '../wizard-footer'
import { WizardFrame } from '../wizard-frame'

export const instant = false
export const metadata = { title: 'Listo' }

export default async function ReadyStepPage() {
  const { view, bar, position, total, prev } = await loadWizard('listo')
  const rows = checklistRows(view.progress, view.latestBookingId)
  return (
    <WizardFrame
      title="Listo para operar"
      description="Tu salón ya está configurado. Lo que sigue son operaciones reales: se marcan solas cuando las haces."
      bar={bar}
      position={position}
      total={total}
    >
      <div className="overflow-hidden rounded-card bg-card shadow-sm ring-1 ring-foreground/10">
        <OnboardingChecklist rows={rows} />
      </div>
      <WizardFooter backHref={prev}>
        <Link href="/inicio" className={`${buttonVariants()} min-w-32`}>
          Ir a Inicio
        </Link>
      </WizardFooter>
    </WizardFrame>
  )
}
