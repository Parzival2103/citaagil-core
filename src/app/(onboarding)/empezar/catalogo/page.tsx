import Link from 'next/link'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { areaOn, currentPlan } from '@/lib/plan'
import { catalogQueries } from '@/modules/catalog/queries'
import { cn } from 'cn'
import { loadWizard } from '../wizard'
import { WizardFrame } from '../wizard-frame'
import { CatalogStepForm } from './catalog-step-form'

export const instant = false
export const metadata = { title: 'Paquetes y servicios' }

export default async function CatalogStepPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  if (!areaOn(currentPlan().name, 'catalog')) notFound()
  const q = await searchParams
  const volver = q.volver === 'inicio'
  const { ctx, bar, position, total, prev, next } = await loadWizard('catalogo')
  const existing = await catalogQueries.countActive(ctx)
  const skipHref = volver ? '/inicio' : next
  return (
    <WizardFrame
      title="Paquetes y servicios"
      description="Lo que vendes, con su precio. Puedes cambiarlo cuando quieras en Configuración."
      bar={bar}
      position={position}
      total={total}
    >
      {existing > 0 ? (
        <p className="text-sm text-muted-foreground">
          Ya tienes {existing} {existing === 1 ? 'renglón' : 'renglones'}. Aquí solo agregas nuevos;
          para editarlos o archivarlos usa Configuración.
        </p>
      ) : null}
      <CatalogStepForm backHref={volver ? '/inicio' : prev} volver={volver}>
        <Link href={skipHref} className={cn(buttonVariants({ variant: 'ghost' }))}>
          Hacerlo después
        </Link>
      </CatalogStepForm>
    </WizardFrame>
  )
}
