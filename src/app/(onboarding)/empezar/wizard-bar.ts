import type { PlanName } from '@/lib/plan'
import { wizardSteps, type WizardId } from '@/modules/onboarding/domain'

export const STEP_TITLE: Record<WizardId, string> = {
  empresa: 'Tu empresa',
  salon: 'Tu primer salón',
  politicas: 'Políticas',
  catalogo: 'Paquetes y servicios',
  equipo: 'Tu equipo',
  listo: 'Listo',
}

export type BarSegment = { id: WizardId; label: string; state: 'done' | 'current' | 'todo' }

export function wizardBar(plan: PlanName, current: WizardId): BarSegment[] {
  const order: WizardId[] = [...wizardSteps(plan), 'listo']
  const index = order.indexOf(current)
  return order.map((id, i) => ({
    id,
    label: STEP_TITLE[id],
    state: i < index ? 'done' : i === index ? 'current' : 'todo',
  }))
}
