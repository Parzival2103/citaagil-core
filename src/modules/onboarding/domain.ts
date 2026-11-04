import type { Role } from '@/lib/authz'
import type { PlanName } from '@/lib/plan'

export type StepId = 'empresa' | 'salon' | 'politicas' | 'catalogo' | 'equipo'
export type MilestoneId = 'cliente' | 'apartado' | 'abono'
export type ItemId = StepId | MilestoneId
export type WizardId = StepId | 'listo'

export type OnboardingFacts = {
  companyConfirmed: boolean
  policiesConfirmed: boolean
  activeVenues: number
  /** Existe o existió un salón, aunque esté archivado. */
  everHadVenue: boolean
  catalogItems: number
  /** Usuarios activos que no son Propietario. */
  teamMembers: number
  customers: number
  /** Eventos en HOLD, CONFIRMED, COMPLETED o EXPIRED. */
  bookings: number
  payments: number
}

export type ProgressItem = {
  id: ItemId
  kind: 'step' | 'milestone'
  required: boolean
  done: boolean
  blocked: boolean
}

export type Progress = {
  items: ProgressItem[]
  doneCount: number
  total: number
  next: ItemId | null
  requiredDone: boolean
  allDone: boolean
}

const REQUIRED: readonly StepId[] = ['empresa', 'salon', 'politicas']

export function wizardSteps(plan: PlanName): StepId[] {
  return plan === 'starter' ? [...REQUIRED] : [...REQUIRED, 'catalogo', 'equipo']
}

export function requiredDone(
  f: Pick<OnboardingFacts, 'companyConfirmed' | 'policiesConfirmed' | 'everHadVenue'>,
): boolean {
  return f.companyConfirmed && f.policiesConfirmed && f.everHadVenue
}

function stepDone(id: StepId, f: OnboardingFacts): boolean {
  switch (id) {
    case 'empresa':
      return f.companyConfirmed
    case 'salon':
      return f.activeVenues > 0
    case 'politicas':
      return f.policiesConfirmed
    case 'catalogo':
      return f.catalogItems > 0
    case 'equipo':
      return f.teamMembers > 0
  }
}

export function buildProgress(plan: PlanName, f: OnboardingFacts): Progress {
  const steps: ProgressItem[] = wizardSteps(plan).map((id) => ({
    id,
    kind: 'step',
    required: REQUIRED.includes(id),
    done: stepDone(id, f),
    blocked: false,
  }))
  const milestones: ProgressItem[] = [
    { id: 'cliente', kind: 'milestone', required: false, done: f.customers > 0, blocked: false },
    { id: 'apartado', kind: 'milestone', required: false, done: f.bookings > 0, blocked: false },
    {
      id: 'abono',
      kind: 'milestone',
      required: false,
      done: f.payments > 0,
      blocked: f.payments === 0 && f.bookings === 0,
    },
  ]
  const items = [...steps, ...milestones]
  const doneCount = items.filter((i) => i.done).length
  return {
    items,
    doneCount,
    total: items.length,
    next: items.find((i) => !i.done && !i.blocked)?.id ?? null,
    requiredDone: requiredDone(f),
    allDone: doneCount === items.length,
  }
}

/** Primer paso obligatorio sin hacer, o `null` si ya no falta ninguno. */
export function firstRequiredPending(f: OnboardingFacts): StepId | null {
  return REQUIRED.find((id) => !stepDone(id, f)) ?? null
}

export function stepHref(id: WizardId): string {
  return `/empezar/${id}`
}

export function neighbours(plan: PlanName, id: WizardId): { prev: string | null; next: string } {
  const order: WizardId[] = [...wizardSteps(plan), 'listo']
  const index = order.indexOf(id)
  const prev = order[index - 1]
  const next = order[index + 1]
  return { prev: prev ? stepHref(prev) : null, next: next ? stepHref(next) : '/inicio' }
}

export function needsWizard(role: Role, requiredDoneNow: boolean): boolean {
  return role === 'OWNER' && !requiredDoneNow
}
